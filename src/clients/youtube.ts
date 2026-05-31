/**
 * YouTube Data API v3 client.
 *
 * Ported from the plori-mcn Go ingest source. Unlike scrape-based adapters,
 * YouTube does real keyword discovery:
 *   - `search.list`        finds channels matching a query,
 *   - `channels.list`      pulls stats + the uploads playlist,
 *   - `playlistItems.list` pulls recent videos from that playlist.
 *
 * Quota note (free tier is 10k units/day): `search.list` costs 100 units,
 * `channels.list` and `playlistItems.list` cost 1 unit each — so `maxChannels`
 * bounds the search cost, not the per-channel cost.
 *
 * Every request authenticates with the `key` query parameter, resolved from the
 * config module (`youtubeApiKey`). Credentials are never read from the
 * environment directly.
 */

import { requireConfig } from "../config/env";
import { resilientFetch } from "../core/fetch";
import { ApiError } from "../core/errors";

/** Provider label used in {@link ApiError}. */
const PROVIDER = "youtube";

/** YouTube Data API v3 root. */
const BASE_URL = "https://www.googleapis.com/youtube/v3";

/** A normalized YouTube channel. */
export interface YoutubeChannel {
  /** Channel ID (e.g. "UC..."). */
  id: string;
  /** Display name of the channel. */
  title: string;
  /** Channel description / "about" text. */
  description: string;
  /** The `@handle`-style custom URL, when the channel has one. */
  customUrl: string;
  /** ISO country code, when set. */
  country: string;
  /** Subscriber count (0 when hidden or unavailable). */
  subscriberCount: number;
  /** Playlist ID holding the channel's uploads (feeds {@link getChannelVideos}). */
  uploadsPlaylistId: string;
  /** Best available avatar/thumbnail URL (high → medium → default). */
  thumbnailUrl: string;
}

/** A normalized YouTube video (one upload). */
export interface YoutubeVideo {
  /** Video ID. */
  videoId: string;
  /** Video title. */
  title: string;
  /** Video description. */
  description: string;
  /** RFC3339 publish timestamp. */
  publishedAt: string;
  /** Canonical watch URL. */
  url: string;
}

/** A channel plus its most recent uploads. */
export type YoutubeChannelProfile = YoutubeChannel & {
  /** Recent uploads for this channel (empty if none / fetch failed). */
  videos: YoutubeVideo[];
};

// --- Raw API response shapes (internal) ------------------------------------

interface SearchResponse {
  items?: Array<{ id?: { channelId?: string } }>;
}

interface ChannelsResponse {
  items?: Array<{
    id?: string;
    snippet?: {
      title?: string;
      description?: string;
      customUrl?: string;
      country?: string;
      thumbnails?: {
        default?: { url?: string };
        medium?: { url?: string };
        high?: { url?: string };
      };
    };
    statistics?: { subscriberCount?: string };
    contentDetails?: { relatedPlaylists?: { uploads?: string } };
  }>;
}

interface PlaylistItemsResponse {
  items?: Array<{
    snippet?: {
      title?: string;
      description?: string;
      publishedAt?: string;
      resourceId?: { videoId?: string };
    };
  }>;
}

// --- HTTP helper -----------------------------------------------------------

/**
 * Issues a GET against the Data API, injecting the API key, and returns parsed
 * JSON. Throws {@link ApiError} on a non-2xx response.
 */
async function getJson<T>(
  path: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<T> {
  const key = requireConfig("youtubeApiKey");
  const search = new URLSearchParams(params);
  search.set("key", key);
  const url = `${BASE_URL}${path}?${search.toString()}`;

  const res = await resilientFetch(url, { method: "GET", signal });
  if (!res.ok) {
    throw new ApiError(PROVIDER, res.status, res.statusText, await res.text());
  }
  return (await res.json()) as T;
}

// --- Public API ------------------------------------------------------------

/**
 * Searches for channels matching `query`.
 *
 * `GET /search?part=snippet&type=channel&q&maxResults`
 *
 * @returns the matched channel IDs (`items[].id.channelId`).
 */
export async function searchChannels(options: {
  /** Free-text query. */
  query: string;
  /** Maximum number of channels to return. Default 10. */
  maxResults?: number;
  signal?: AbortSignal;
}): Promise<string[]> {
  const { query, maxResults = 10, signal } = options;

  const data = await getJson<SearchResponse>(
    "/search",
    {
      part: "snippet",
      type: "channel",
      q: query,
      maxResults: String(maxResults),
    },
    signal,
  );

  const ids: string[] = [];
  for (const item of data.items ?? []) {
    const channelId = item.id?.channelId;
    if (channelId) ids.push(channelId);
  }
  return ids;
}

/**
 * Fetches full channel records (snippet + statistics + content details).
 *
 * `GET /channels?part=snippet,statistics,contentDetails&id=CSV`
 *
 * @returns one {@link YoutubeChannel} per resolved channel; `[]` if no IDs.
 */
export async function getChannels(options: {
  /** Channel IDs to look up. */
  channelIds: string[];
  signal?: AbortSignal;
}): Promise<YoutubeChannel[]> {
  const { channelIds, signal } = options;
  if (channelIds.length === 0) return [];

  const data = await getJson<ChannelsResponse>(
    "/channels",
    {
      part: "snippet,statistics,contentDetails",
      id: channelIds.join(","),
    },
    signal,
  );

  return (data.items ?? []).map((c) => {
    const snippet = c.snippet ?? {};
    const thumbnails = snippet.thumbnails ?? {};
    const thumbnailUrl =
      thumbnails.high?.url ?? thumbnails.medium?.url ?? thumbnails.default?.url ?? "";
    const subscriberCount = parseInt(c.statistics?.subscriberCount ?? "", 10);

    return {
      id: c.id ?? "",
      title: snippet.title ?? "",
      description: snippet.description ?? "",
      customUrl: snippet.customUrl ?? "",
      country: snippet.country ?? "",
      subscriberCount: Number.isNaN(subscriberCount) ? 0 : subscriberCount,
      uploadsPlaylistId: c.contentDetails?.relatedPlaylists?.uploads ?? "",
      thumbnailUrl,
    };
  });
}

/**
 * Fetches recent videos from an uploads playlist.
 *
 * `GET /playlistItems?part=snippet&playlistId&maxResults`
 *
 * @returns one {@link YoutubeVideo} per playlist item.
 */
export async function getChannelVideos(options: {
  /** Uploads playlist ID (see {@link YoutubeChannel.uploadsPlaylistId}). */
  playlistId: string;
  /** Maximum number of videos to return. Default 5. */
  maxResults?: number;
  signal?: AbortSignal;
}): Promise<YoutubeVideo[]> {
  const { playlistId, maxResults = 5, signal } = options;

  const data = await getJson<PlaylistItemsResponse>(
    "/playlistItems",
    {
      part: "snippet",
      playlistId,
      maxResults: String(maxResults),
    },
    signal,
  );

  return (data.items ?? []).map((item) => {
    const snippet = item.snippet ?? {};
    const videoId = snippet.resourceId?.videoId ?? "";
    return {
      videoId,
      title: snippet.title ?? "",
      description: snippet.description ?? "",
      publishedAt: snippet.publishedAt ?? "",
      url: `https://www.youtube.com/watch?v=${videoId}`,
    };
  });
}

/**
 * End-to-end discovery: search channels for `query`, hydrate each channel, and
 * attach its recent uploads.
 *
 * A failed video fetch for one channel is swallowed (defaults to `[]`) so it
 * never aborts the others.
 */
export async function discoverChannels(options: {
  /** Free-text query. */
  query: string;
  /** Maximum number of channels to discover. Default 10. */
  maxChannels?: number;
  /** Recent videos to fetch per channel. Default 5. */
  videosPerChannel?: number;
  signal?: AbortSignal;
}): Promise<YoutubeChannelProfile[]> {
  const { query, maxChannels = 10, videosPerChannel = 5, signal } = options;

  const channelIds = await searchChannels({ query, maxResults: maxChannels, signal });
  if (channelIds.length === 0) return [];

  const channels = await getChannels({ channelIds, signal });

  const profiles: YoutubeChannelProfile[] = [];
  for (const channel of channels) {
    let videos: YoutubeVideo[] = [];
    if (channel.uploadsPlaylistId) {
      try {
        videos = await getChannelVideos({
          playlistId: channel.uploadsPlaylistId,
          maxResults: videosPerChannel,
          signal,
        });
      } catch {
        // A missing/failed works list shouldn't drop the profile or the others.
        videos = [];
      }
    }
    profiles.push({ ...channel, videos });
  }
  return profiles;
}
