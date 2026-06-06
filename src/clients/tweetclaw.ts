import { getConfig, requireConfig } from "../config/env";
import { ApiError } from "../core/errors";
import { resilientFetch } from "../core/fetch";

/**
 * TweetClaw/Xquik client for optional X/Twitter reads.
 *
 * TweetClaw exposes these same Xquik-backed read paths to OpenClaw users. This
 * direct client keeps scoutkit usable outside OpenClaw while returning the same
 * normalized shapes as the rest of the registry.
 */

const PROVIDER = "TweetClaw/Xquik";
const DEFAULT_BASE_URL = "https://xquik.com";

/** A normalized tweet returned by TweetClaw-compatible search. */
export interface TweetClawTweet {
  id: string;
  url: string;
  text: string;
  /** Author handle (without leading @) when returned by the source. */
  author: string;
  /** Author display name when returned by the source. */
  authorName: string;
  authorFollowers: number;
  likes: number;
  retweets: number;
  replies: number;
  quotes: number;
  views: number;
  createdAt: string;
}

/** A normalized X/Twitter user profile returned by Xquik. */
export interface TweetClawUserInfo {
  id: string;
  name: string;
  userName: string;
  description: string;
  location: string;
  followers: number;
  following: number;
  isVerified: boolean;
}

function authHeaders(): Record<string, string> {
  return { "x-api-key": requireConfig("xquikApiKey") };
}

function baseUrl(): string {
  return (getConfig().xquikBaseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "bigint") return String(value);
  return "";
}

function asNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function firstString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = asString(record[key]);
    if (value) return value;
  }
  return "";
}

function firstNumber(record: Record<string, unknown>, keys: string[]): number {
  for (const key of keys) {
    const value = asNumber(record[key]);
    if (value) return value;
  }
  return 0;
}

function mapTweet(value: unknown): TweetClawTweet {
  const record = asRecord(value);
  const authorRecord = asRecord(record.author);
  const author =
    firstString(authorRecord, ["username", "userName", "screenName", "screen_name"]) ||
    asString(record.author).replace(/^@/, "") ||
    "unknown";
  const id = firstString(record, ["id", "tweetId", "tweet_id"]);
  const url =
    firstString(record, ["url", "tweetUrl", "tweet_url"]) ||
    (id ? `https://x.com/${author === "unknown" ? "i/web" : author}/status/${id}` : "");

  return {
    id,
    url,
    text: firstString(record, ["text", "fullText", "full_text"]),
    author,
    authorName: firstString(authorRecord, ["name", "displayName", "display_name"]),
    authorFollowers: firstNumber(authorRecord, ["followers", "followersCount", "followers_count"]),
    likes: firstNumber(record, ["likeCount", "likes", "like_count"]),
    retweets: firstNumber(record, ["retweetCount", "retweets", "retweet_count"]),
    replies: firstNumber(record, ["replyCount", "replies", "reply_count"]),
    quotes: firstNumber(record, ["quoteCount", "quotes", "quote_count"]),
    views: firstNumber(record, ["viewCount", "views", "view_count"]),
    createdAt: firstString(record, ["createdAt", "created", "created_at"]),
  };
}

function mapUserInfo(value: unknown): TweetClawUserInfo {
  const record = asRecord(value);
  return {
    id: firstString(record, ["id", "userId", "user_id"]),
    name: firstString(record, ["name", "displayName", "display_name"]),
    userName: firstString(record, ["username", "userName", "screenName", "screen_name"]),
    description: firstString(record, ["description", "bio"]),
    location: firstString(record, ["location"]),
    followers: firstNumber(record, ["followers", "followersCount", "followers_count"]),
    following: firstNumber(record, ["following", "followingCount", "following_count"]),
    isVerified: Boolean(record.verified ?? record.isVerified ?? false),
  };
}

function tweetsFromEnvelope(value: unknown): unknown[] {
  const record = asRecord(value);
  const data = asRecord(record.data);
  if (Array.isArray(record.tweets)) return record.tweets;
  if (Array.isArray(data.tweets)) return data.tweets;
  if (Array.isArray(record.results)) return record.results;
  return [];
}

/** Search tweets by X search syntax through Xquik's TweetClaw-compatible path. */
export async function tweetClawSearchTweets(opts: {
  query: string;
  maxResults?: number;
  signal?: AbortSignal;
}): Promise<TweetClawTweet[]> {
  const { query, maxResults = 20, signal } = opts;
  const url = new URL("/api/v1/x/tweets/search", baseUrl());
  url.searchParams.set("q", query);
  url.searchParams.set("limit", String(maxResults));

  const res = await resilientFetch(url.toString(), {
    method: "GET",
    headers: authHeaders(),
    signal,
  });
  if (!res.ok) {
    throw new ApiError(PROVIDER, res.status, res.statusText, await res.text());
  }

  return tweetsFromEnvelope(await res.json()).map(mapTweet).slice(0, maxResults);
}

/** Look up an X/Twitter user by handle through Xquik. */
export async function tweetClawUserInfo(opts: {
  userName: string;
  signal?: AbortSignal;
}): Promise<TweetClawUserInfo> {
  const { userName, signal } = opts;
  const handle = userName.replace(/^@/, "");
  const url = new URL(`/api/v1/x/users/${encodeURIComponent(handle)}`, baseUrl());

  const res = await resilientFetch(url.toString(), {
    method: "GET",
    headers: authHeaders(),
    signal,
  });
  if (!res.ok) {
    throw new ApiError(PROVIDER, res.status, res.statusText, await res.text());
  }

  return mapUserInfo(await res.json());
}
