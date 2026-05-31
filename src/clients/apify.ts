/**
 * Apify client — run actors synchronously and scrape TikTok profiles.
 *
 * Ported from plori-mcn's `apidojo/tiktok-profile-scraper` ingest source, with
 * the project-specific coupling (ingest.RawProfile grouping, engagement-rate
 * math) stripped out and a generic actor runner added. The wire behaviour
 * (endpoint, query params, request body, response-field mapping) is preserved.
 *
 * Auth: the Apify token is passed as the `token` query param, resolved from the
 * config module (never read from process.env directly).
 */

import { requireConfig } from "../config/env";
import { resilientFetch } from "../core/fetch";
import { ApiError } from "../core/errors";

const PROVIDER = "apify";
const BASE_URL = "https://api.apify.com/v2";

/** Default per-run timeout: the run-sync endpoint blocks until the actor finishes. */
const DEFAULT_RUN_TIMEOUT_MS = 300_000;

/** Options for {@link runActorSync}. */
export interface RunActorSyncOptions {
  /** Actor id, tilde-separated for the API path, e.g. "apidojo~tiktok-profile-scraper". */
  actorId: string;
  /** Actor input JSON, sent as the request body. */
  input: Record<string, unknown>;
  /** Cap on the number of dataset items returned (appended as `&maxItems=N`). */
  maxItems?: number;
  /** Per-run timeout in milliseconds. Default 5 minutes. */
  timeoutMs?: number;
  /** Optional abort signal, forwarded to the underlying fetch. */
  signal?: AbortSignal;
}

/**
 * Run an Apify actor synchronously and return its dataset items.
 *
 * Calls `POST /acts/{actorId}/run-sync-get-dataset-items`, which blocks until
 * the run finishes and responds with the dataset items array directly (no
 * polling). The token is supplied as the `token` query param.
 */
export async function runActorSync<T = unknown>(
  options: RunActorSyncOptions,
): Promise<T[]> {
  const { actorId, input, maxItems, timeoutMs = DEFAULT_RUN_TIMEOUT_MS, signal } = options;
  const token = requireConfig("apifyToken");

  let url = `${BASE_URL}/acts/${actorId}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}`;
  if (maxItems !== undefined) {
    url += `&maxItems=${maxItems}`;
  }

  const res = await resilientFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    timeoutMs,
    signal,
  });

  if (!res.ok) {
    throw new ApiError(PROVIDER, res.status, res.statusText, await res.text());
  }

  return (await res.json()) as T[];
}

/** A TikTok channel (creator) embedded in each scraped post. */
export interface TiktokChannel {
  /** Display name. */
  name: string;
  /** Handle (no leading @). */
  username: string;
  /** Channel URL. */
  url: string;
  /** Whether the account is verified. */
  verified: boolean;
  /** Follower count. */
  followers: number;
  /** Following count. */
  following: number;
  /** Number of public videos. */
  videos: number;
  /** Profile bio / signature text. */
  bio: string;
}

/** A single TikTok post returned by the profile scraper. */
export interface TiktokPost {
  /** Post id. */
  id: string;
  /** Caption / title. */
  title: string;
  /** View count. */
  views: number;
  /** Like count. */
  likes: number;
  /** Comment count. */
  comments: number;
  /** Share count. */
  shares: number;
  /** Hashtags used in the post. */
  hashtags: string[];
  /** Upload time, unix seconds. */
  uploadedAt: number;
  /** Canonical URL of the post. */
  postUrl: string;
  /** The channel that authored the post. */
  channel: TiktokChannel;
}

/** Options for {@link scrapeTiktokProfiles}. */
export interface ScrapeTiktokProfilesOptions {
  /** TikTok usernames to scrape (no leading @). */
  usernames: string[];
  /** Max posts to pull per profile. Default 10. */
  maxItemsPerProfile?: number;
  /** Optional abort signal, forwarded to the underlying fetch. */
  signal?: AbortSignal;
}

/** Actor id for the apidojo TikTok profile scraper (tilde-separated for the API path). */
const TIKTOK_ACTOR_ID = "apidojo~tiktok-profile-scraper";

/** Shape of a raw dataset item from the TikTok actor (internal). */
interface RawTiktokPost {
  id?: string;
  title?: string;
  views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  hashtags?: string[];
  uploadedAt?: number;
  postPage?: string;
  channel?: {
    name?: string;
    username?: string;
    url?: string;
    verified?: boolean;
    followers?: number;
    following?: number;
    videos?: number;
    bio?: string;
    signature?: string;
  };
}

/**
 * Scrape recent posts for one or more TikTok profiles via the
 * `apidojo/tiktok-profile-scraper` actor.
 *
 * The actor returns a flat list of posts (each carrying its channel metadata);
 * `maxItems` is set to `maxItemsPerProfile * usernames.length` to bound spend.
 */
export async function scrapeTiktokProfiles(
  options: ScrapeTiktokProfilesOptions,
): Promise<TiktokPost[]> {
  const { usernames, maxItemsPerProfile = 10, signal } = options;

  const raw = await runActorSync<RawTiktokPost>({
    actorId: TIKTOK_ACTOR_ID,
    input: {
      usernames,
      maxItems: maxItemsPerProfile * usernames.length,
    },
    signal,
  });

  return raw.map((p): TiktokPost => {
    const ch = p.channel ?? {};
    return {
      id: p.id ?? "",
      title: p.title ?? "",
      views: p.views ?? 0,
      likes: p.likes ?? 0,
      comments: p.comments ?? 0,
      shares: p.shares ?? 0,
      hashtags: p.hashtags ?? [],
      uploadedAt: p.uploadedAt ?? 0,
      postUrl: p.postPage ?? "",
      channel: {
        name: ch.name ?? "",
        username: ch.username ?? "",
        url: ch.url ?? "",
        verified: ch.verified ?? false,
        followers: ch.followers ?? 0,
        following: ch.following ?? 0,
        videos: ch.videos ?? 0,
        bio: ch.bio || ch.signature || "",
      },
    };
  });
}
