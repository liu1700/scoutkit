import { getConfig, requireConfig } from "../config/env";
import { resilientFetch } from "../core/fetch";
import { ApiError } from "../core/errors";

/** Bind the host and key once per operation, including all cursor pages. */
function connection() {
  const key = getConfig().blipbirdApiKey?.trim();
  return key
    ? { provider: "blipbird", origin: "https://api.blipbird.com", key }
    : { provider: "twitterapi.io", origin: "https://api.twitterapi.io", key: requireConfig("twitterApiKey") };
}

async function read(client: ReturnType<typeof connection>, url: URL, signal?: AbortSignal) {
  const res = await resilientFetch(url.toString(), {
    method: "GET",
    headers: { "X-API-Key": client.key },
    signal,
    redirect: "error",
    // Don't repeat a potentially billable read after a network failure.
    retries: client.provider === "blipbird" ? 0 : undefined,
  });
  if (!res.ok) {
    throw new ApiError(client.provider, res.status, res.statusText, await res.text());
  }
  const body = await res.json();
  if (body?.status === "error") {
    throw new ApiError(client.provider, res.status, "Lookup failed", String(body.message || body.msg || ""));
  }
  return body;
}

/** A normalized tweet returned by every tweet-producing endpoint. */
export interface Tweet {
  id: string;
  url: string;
  text: string;
  /** Author handle (without leading @). */
  author: string;
  /** Author display name. */
  authorName: string;
  authorFollowers: number;
  likes: number;
  retweets: number;
  replies: number;
  quotes: number;
  views: number;
  createdAt: string;
}

/** A normalized Twitter user profile. */
export interface TwitterUserInfo {
  id: string;
  name: string;
  userName: string;
  description: string;
  location: string;
  followers: number;
  following: number;
  isVerified: boolean;
}

/** Raw tweet shape as returned on the wire by twitterapi.io. */
interface RawTweet {
  id: string;
  url: string;
  text: string;
  likeCount?: number;
  retweetCount?: number;
  replyCount?: number;
  quoteCount?: number;
  viewCount?: number;
  createdAt: string;
  author?: { userName?: string; name?: string; followersCount?: number };
}

/** Raw user-info shape (under `data`) as returned by /twitter/user/info. */
interface RawUserInfo {
  id?: string;
  name?: string;
  userName?: string;
  description?: string;
  location?: string;
  followers?: number;
  following?: number;
  isVerified?: boolean;
}

/** A single page of tweets after envelope normalization. */
interface Page {
  tweets: RawTweet[];
  has_next_page: boolean;
  next_cursor: string | null;
}

function mapTweet(t: RawTweet): Tweet {
  return {
    id: t.id,
    url: t.url,
    text: t.text,
    author: t.author?.userName || "unknown",
    authorName: t.author?.name || "",
    authorFollowers: t.author?.followersCount || 0,
    likes: t.likeCount || 0,
    retweets: t.retweetCount || 0,
    replies: t.replyCount || 0,
    quotes: t.quoteCount || 0,
    views: t.viewCount || 0,
    createdAt: t.createdAt,
  };
}

/**
 * Internal: issue a GET against a tweet endpoint and normalize the envelope.
 *
 * Endpoint shapes vary: /advanced_search returns { tweets, has_next_page,
 * next_cursor }; /user/last_tweets and /list/tweets wrap tweets under .data.
 */
async function request(
  client: ReturnType<typeof connection>,
  path: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<Page> {
  const url = new URL(path, client.origin);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const j = await read(client, url, signal) as {
    tweets?: RawTweet[];
    data?: { tweets?: RawTweet[] };
    has_next_page?: boolean;
    next_cursor?: string | null;
  };
  const tweets = j.tweets ?? j.data?.tweets;
  if (!Array.isArray(tweets)) throw new ApiError(client.provider, 200, "Missing tweets", "");
  return {
    tweets,
    has_next_page: j.has_next_page ?? false,
    next_cursor: j.next_cursor ?? null,
  };
}

/**
 * Internal: walk up to 5 pages of a cursor-paginated tweet endpoint, stopping
 * once `maxResults` is reached or there is no next page.
 */
async function paginate(
  path: string,
  baseParams: Record<string, string>,
  maxResults: number,
  signal?: AbortSignal,
): Promise<RawTweet[]> {
  const client = connection();
  const seen = new Set<string>();
  const out: RawTweet[] = [];
  let cursor = "";
  for (let pageNum = 0; pageNum < 5; pageNum++) {
    const page = await request(client, path, { ...baseParams, cursor }, signal);
    out.push(...(page.tweets || []));
    if (out.length >= maxResults || !page.has_next_page || !page.next_cursor) break;
    if (seen.has(page.next_cursor)) break;
    seen.add(page.next_cursor);
    cursor = page.next_cursor;
  }
  return out;
}

function applySince(tweets: Tweet[], sinceISO?: string): Tweet[] {
  if (!sinceISO) return tweets;
  const cutoff = new Date(sinceISO).getTime();
  return tweets.filter((t) => new Date(t.createdAt).getTime() >= cutoff);
}

/** Run twitterapi.io advanced search and return matching tweets. */
export async function searchTweets(opts: {
  query: string;
  queryType?: "Latest" | "Top";
  maxResults?: number;
  minLikes?: number;
  signal?: AbortSignal;
}): Promise<Tweet[]> {
  const { query, queryType = "Latest", maxResults = 20, minLikes = 0, signal } = opts;
  const page = await request(
    connection(),
    "/twitter/tweet/advanced_search",
    { query, queryType, cursor: "" },
    signal,
  );
  const tweets = (page.tweets || []).map(mapTweet);
  return tweets.filter((t) => t.likes >= minLikes).slice(0, maxResults);
}

/** Fetch a user's most recent tweets (paginated, optionally since a cutoff). */
export async function getUserLastTweets(opts: {
  userName: string;
  maxResults?: number;
  sinceISO?: string;
  signal?: AbortSignal;
}): Promise<Tweet[]> {
  const { userName, maxResults = 20, sinceISO, signal } = opts;
  const raw = await paginate("/twitter/user/last_tweets", { userName }, maxResults, signal);
  const tweets = raw.map(mapTweet);
  return applySince(tweets, sinceISO).slice(0, maxResults);
}

/** Fetch tweets from a Twitter list (paginated, optionally since a cutoff). */
export async function getListTweets(opts: {
  listId: string;
  maxResults?: number;
  sinceISO?: string;
  signal?: AbortSignal;
}): Promise<Tweet[]> {
  const { listId, maxResults = 20, sinceISO, signal } = opts;
  const raw = await paginate("/twitter/list/tweets", { listId }, maxResults, signal);
  const tweets = raw.map(mapTweet);
  return applySince(tweets, sinceISO).slice(0, maxResults);
}

/** Resolve a user's profile by handle. */
export async function getUserInfo(opts: {
  userName: string;
  signal?: AbortSignal;
}): Promise<TwitterUserInfo> {
  const { userName, signal } = opts;
  const client = connection();
  const url = new URL("/twitter/user/info", client.origin);
  url.searchParams.set("userName", userName);

  const j = await read(client, url, signal) as { data?: RawUserInfo };
  if (!j.data?.id) throw new ApiError(client.provider, 200, "Missing user profile", "");
  const d = j.data;
  return {
    id: d.id || "",
    name: d.name || "",
    userName: d.userName || "",
    description: d.description || "",
    location: d.location || "",
    followers: d.followers || 0,
    following: d.following || 0,
    isVerified: d.isVerified ?? false,
  };
}
