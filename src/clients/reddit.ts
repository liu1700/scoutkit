// src/clients/reddit.ts
//
// Reddit OAuth (app-only / client_credentials flow) client.
//
// Uses Reddit's own API (oauth.reddit.com), which gives ~1000 req / 10-minute
// window for free on an existing web app.
//
// Responsibilities:
//   - getAccessToken(): cached bearer token (token TTL minus 1h buffer)
//   - redditSearch(): run a subreddit search, map to normalized RedditPost
//   - redditComments(): pull a post's top-level comment tree, map to
//     normalized RedditComment
//   - fetchHotPosts(): a subreddit's /hot listing
//   - fetchTopComments(): thin {score, body} wrapper around redditComments
//   - getThread(): a post + its recursively flattened comment tree
//
// Rate limiting is handled by reading x-ratelimit-remaining / -reset headers
// after each call. When remaining < RATE_LIMIT_FLOOR we sleep until reset so
// the next call doesn't 429. 429s that slip through get exponential backoff,
// and a 401 drops the cached token and retries once.

import { requireConfig } from "../config/env";
import { resilientFetch } from "../core/fetch";
import { ApiError } from "../core/errors";
import { sleep } from "../core/sleep";

const PROVIDER = "reddit";
const TOKEN_URL = "https://www.reddit.com/api/v1/access_token";
const API_BASE = "https://oauth.reddit.com";

// Refresh 1h before the reported expiry so a long-running job never uses a
// token that expires mid-request.
const TOKEN_BUFFER_MS = 60 * 60 * 1000;

// When x-ratelimit-remaining drops below this, sleep until the window resets
// before issuing the next request. Keeps us well away from the hard
// 0-remaining wall where Reddit returns 429.
const RATE_LIMIT_FLOOR = 30;

/**
 * Normalized Reddit post (snake_case Reddit fields mapped to camelCase,
 * created_utc converted to an ISO string).
 */
export interface RedditPost {
  type: "post";
  id: string;
  title: string;
  author: string;
  subreddit: string;
  score: number;
  upvoteRatio: number;
  numComments: number;
  createdAt: string;
  url: string;
  permalink: string;
  selfText: string;
  linkFlairText: string | null;
  scrapedAt: string;
}

/**
 * Normalized Reddit comment (snake_case Reddit fields mapped to camelCase,
 * created_utc converted to an ISO string). `replies` is a count, not a tree.
 */
export interface RedditComment {
  type: "comment";
  id: string;
  postId: string;
  postTitle: string;
  author: string;
  body: string;
  score: number;
  depth: number;
  isSubmitter: boolean;
  parentId: string;
  replies: number;
  createdAt: string;
  permalink: string;
  scrapedAt: string;
}

// Module-scoped token cache. Survives across multiple calls within the same
// process — each run reuses one token instead of minting many.
let cachedToken: { value: string; expiresAt: number } | null = null;

/** Resolve the three Reddit OAuth credentials from the config module. */
function requireCreds(): { id: string; secret: string; userAgent: string } {
  return {
    id: requireConfig("redditClientId"),
    secret: requireConfig("redditClientSecret"),
    userAgent: requireConfig("redditUserAgent"),
  };
}

/**
 * Get a Reddit app-only access token, using a module-level cache.
 * The client_credentials grant works for "web app" type apps that have a
 * client_secret — the redirect_uri configured on the app is never hit.
 */
export async function getAccessToken(signal?: AbortSignal): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) {
    return cachedToken.value;
  }
  const { id, secret, userAgent } = requireCreds();
  const creds = Buffer.from(`${id}:${secret}`).toString("base64");
  const res = await resilientFetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${creds}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": userAgent,
    },
    body: "grant_type=client_credentials",
    signal,
  });
  if (!res.ok) {
    throw new ApiError(PROVIDER, res.status, res.statusText, await res.text());
  }
  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) {
    throw new Error("Reddit OAuth response missing access_token");
  }
  const expiresInMs = (data.expires_in ?? 3600) * 1000;
  cachedToken = {
    value: data.access_token,
    // Never trust the token for longer than expiresInMs - buffer, to avoid a
    // race where Reddit expires it mid-flight in a long run.
    expiresAt: Date.now() + Math.max(60_000, expiresInMs - TOKEN_BUFFER_MS),
  };
  return data.access_token;
}

/** Clear the module-level token cache (mainly for tests). */
export function resetTokenCache(): void {
  cachedToken = null;
}

interface FetchOptions {
  signal?: AbortSignal;
  retries?: number;
}

/**
 * GET an API path under oauth.reddit.com with the cached bearer token,
 * honouring rate-limit headers and retrying on 429/401.
 */
async function redditFetch<T = unknown>(
  path: string,
  opts?: FetchOptions,
): Promise<T> {
  const retries = opts?.retries ?? 3;
  let lastErr: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (opts?.signal?.aborted) throw new Error("Aborted");

    const token = await getAccessToken(opts?.signal);
    const { userAgent } = requireCreds();
    const res = await resilientFetch(`${API_BASE}${path}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "User-Agent": userAgent,
      },
      signal: opts?.signal,
    });

    // 401: token probably expired mid-run — drop cache and try once more.
    if (res.status === 401 && attempt < retries) {
      cachedToken = null;
      continue;
    }

    // 429: respect Retry-After if present, otherwise exponential backoff.
    if (res.status === 429 && attempt < retries) {
      const retryAfter = Number(res.headers.get("retry-after"));
      const delayMs =
        Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000
          : Math.min(30_000, 1000 * 2 ** attempt);
      console.warn(
        `[reddit] 429 on ${path}, retry ${attempt + 1}/${retries} in ${delayMs}ms`,
      );
      await sleep(delayMs, opts?.signal);
      continue;
    }

    if (!res.ok) {
      throw new ApiError(PROVIDER, res.status, res.statusText, await res.text());
    }

    // Proactive throttle: if the window is nearly spent, sleep until it
    // resets. Reddit's remaining header is a float like "999.0".
    const remaining = parseFloat(res.headers.get("x-ratelimit-remaining") ?? "");
    const reset = parseFloat(res.headers.get("x-ratelimit-reset") ?? "");
    if (
      Number.isFinite(remaining) &&
      Number.isFinite(reset) &&
      remaining < RATE_LIMIT_FLOOR &&
      reset > 0
    ) {
      console.warn(
        `[reddit] rate limit low: ${remaining} left, sleeping ${Math.ceil(reset)}s`,
      );
      await sleep(Math.ceil(reset) * 1000, opts?.signal);
    }

    return (await res.json()) as T;
  }

  throw lastErr ?? new Error(`Reddit fetch exhausted retries: ${path}`);
}

// Raw API shapes (snake_case, as Reddit returns them). Kept internal —
// callers see the mapped RedditPost / RedditComment.
interface RawPost {
  id: string;
  title: string;
  author: string;
  subreddit: string;
  score: number;
  upvote_ratio: number;
  num_comments: number;
  created_utc: number;
  url: string;
  permalink: string;
  selftext: string;
  link_flair_text: string | null;
}

interface RawComment {
  id: string;
  author: string;
  body: string;
  score: number;
  depth: number;
  is_submitter: boolean;
  parent_id: string;
  created_utc: number;
  permalink: string;
  replies: unknown;
}

interface Listing<T> {
  kind: "Listing";
  data: { children: Array<{ kind: string; data: T }> };
}

function epochToIso(utc: number): string {
  return new Date(utc * 1000).toISOString();
}

function mapPost(raw: RawPost): RedditPost {
  return {
    type: "post",
    id: raw.id,
    title: raw.title,
    author: raw.author,
    subreddit: raw.subreddit,
    score: raw.score,
    upvoteRatio: raw.upvote_ratio,
    numComments: raw.num_comments,
    createdAt: epochToIso(raw.created_utc),
    url: raw.url,
    permalink: raw.permalink,
    selfText: raw.selftext ?? "",
    linkFlairText: raw.link_flair_text ?? null,
    scrapedAt: new Date().toISOString(),
  };
}

function mapComment(
  raw: RawComment,
  postId: string,
  postTitle: string,
): RedditComment {
  // `replies` can be "" (no replies), or a Listing. We only surface a count
  // because callers don't need the nested tree.
  let replyCount = 0;
  if (raw.replies && typeof raw.replies === "object") {
    const children =
      (raw.replies as { data?: { children?: unknown[] } }).data?.children ?? [];
    replyCount = children.length;
  }
  return {
    type: "comment",
    id: raw.id,
    postId,
    postTitle,
    author: raw.author,
    body: raw.body ?? "",
    score: raw.score,
    depth: raw.depth ?? 0,
    isSubmitter: raw.is_submitter ?? false,
    parentId: raw.parent_id,
    replies: replyCount,
    createdAt: epochToIso(raw.created_utc),
    permalink: raw.permalink,
    scrapedAt: new Date().toISOString(),
  };
}

const VALID_SORTS = ["relevance", "hot", "new", "top", "rising"] as const;
/** Sort order accepted by Reddit's search endpoint. */
export type RedditSort = (typeof VALID_SORTS)[number];

const VALID_TIME_FILTERS = ["hour", "day", "week", "month", "year", "all"] as const;
/** Time window accepted by Reddit's search endpoint. */
export type RedditTimeFilter = (typeof VALID_TIME_FILTERS)[number];

/** Options for {@link redditSearch}. */
export interface RedditSearchOpts {
  subreddit: string;
  query: string;
  sort: RedditSort;
  timeFilter: RedditTimeFilter;
  limit: number;
  signal?: AbortSignal;
}

/**
 * Search a single subreddit.
 * GET /r/{sub}/search?q={query}&restrict_sr=1&sort={sort}&t={timeFilter}&limit={limit}
 */
export async function redditSearch(opts: RedditSearchOpts): Promise<RedditPost[]> {
  const params = new URLSearchParams({
    q: opts.query,
    restrict_sr: "1",
    sort: opts.sort,
    t: opts.timeFilter,
    limit: String(Math.min(Math.max(opts.limit, 1), 100)),
  });
  const path = `/r/${encodeURIComponent(opts.subreddit)}/search?${params}`;
  const json = await redditFetch<Listing<RawPost>>(path, { signal: opts.signal });
  const children = json?.data?.children ?? [];
  return children
    .filter((c) => c.kind === "t3" && c.data)
    .map((c) => mapPost(c.data));
}

/** Options for {@link redditComments}. */
export interface RedditCommentsOpts {
  postId: string;
  postTitle: string;
  depth: number;
  limit: number;
  signal?: AbortSignal;
}

/**
 * Fetch a single post's comment tree. Reddit's /comments/{id} endpoint returns
 * a 2-element array: [postListing, commentsListing]. We only read the second.
 * `depth=1` gives top-level comments only.
 *
 * "more" placeholders (the `load more comments` stubs) are dropped.
 */
export async function redditComments(
  opts: RedditCommentsOpts,
): Promise<RedditComment[]> {
  const params = new URLSearchParams({
    depth: String(Math.max(opts.depth, 1)),
    limit: String(Math.min(Math.max(opts.limit, 1), 500)),
    sort: "top",
  });
  const path = `/comments/${encodeURIComponent(opts.postId)}?${params}`;
  const json = await redditFetch<Array<Listing<RawComment>>>(path, {
    signal: opts.signal,
  });
  if (!Array.isArray(json) || json.length < 2) return [];
  const children = json[1]?.data?.children ?? [];
  const out: RedditComment[] = [];
  for (const c of children) {
    if (c.kind === "t1" && c.data) {
      out.push(mapComment(c.data, opts.postId, opts.postTitle));
    }
    // c.kind === "more" is skipped — loading those would double request cost.
  }
  return out;
}

/** Options for {@link fetchHotPosts}. */
export interface FetchHotPostsOpts {
  limit?: number;
  /** Currently informational; /hot doesn't support a time filter. */
  sinceHours?: number;
  signal?: AbortSignal;
}

/**
 * Fetch hot posts from a subreddit's /hot endpoint.
 * Returns the same shape as redditSearch — Reddit's hot algorithm already
 * weights recency, so `sinceHours` is ignored at the API level (Reddit doesn't
 * accept a time filter on /hot), but it's accepted in opts for API parity.
 */
export async function fetchHotPosts(
  subreddit: string,
  opts: FetchHotPostsOpts = {},
): Promise<RedditPost[]> {
  const params = new URLSearchParams({
    limit: String(Math.min(Math.max(opts.limit ?? 25, 1), 100)),
  });
  const path = `/r/${encodeURIComponent(subreddit)}/hot?${params}`;
  const json = await redditFetch<Listing<RawPost>>(path, { signal: opts.signal });
  const children = json?.data?.children ?? [];
  return children
    .filter((c) => c.kind === "t3" && c.data)
    .map((c) => mapPost(c.data));
}

/** Options for {@link fetchTopComments}. */
export interface FetchTopCommentsOpts {
  limit?: number;
  postTitle?: string;
  signal?: AbortSignal;
}

/**
 * Thin convenience wrapper around redditComments that returns just
 * {score, body}. Always uses depth=1 (top-level only) and sort=top.
 */
export async function fetchTopComments(
  postId: string,
  opts: FetchTopCommentsOpts = {},
): Promise<{ score: number; body: string }[]> {
  const comments = await redditComments({
    postId,
    postTitle: opts.postTitle ?? "",
    depth: 1,
    limit: opts.limit ?? 5,
    signal: opts.signal,
  });
  return comments.map((c) => ({ score: c.score, body: c.body }));
}

/**
 * A single comment from {@link getThread}: the comment tree is recursively
 * walked and flattened into this minimal shape, sorted by score descending.
 */
export interface RedditThreadComment {
  author: string;
  score: number;
  depth: number;
  body: string;
  /** Absolute URL: https://reddit.com + the raw comment permalink. */
  permalink: string;
}

/** Options for {@link getThread}. */
export interface GetThreadOpts {
  subreddit: string;
  postId: string;
  /** Comment tree depth to request. Default 4. */
  depth?: number;
  /** Max comments to request. Default 200. */
  limit?: number;
  signal?: AbortSignal;
}

// Raw shapes for the thread endpoint, which mixes the post and comment trees.
interface RawThreadPost {
  title: string;
  author: string;
  subreddit: string;
  score: number;
  upvote_ratio: number;
  num_comments: number;
  created_utc: number;
  url: string;
  permalink: string;
  selftext: string;
  link_flair_text: string | null;
  id: string;
}

interface RawThreadComment {
  author?: string;
  score?: number;
  depth?: number;
  body?: string;
  permalink?: string;
  replies?: unknown;
}

/**
 * Pull a post plus its (recursively flattened) comment tree.
 *
 * GET /r/{sub}/comments/{postId}?limit&depth&raw_json=1 — Reddit returns a
 * 2-element array: [postListing, commentsListing]. The post is mapped to a
 * {@link RedditPost}; the comment tree is walked recursively (kind t1),
 * dropping entries authored by "[deleted]"/"AutoModerator" or with an empty
 * body, then flattened into {@link RedditThreadComment}[] sorted by score desc.
 */
export async function getThread(
  opts: GetThreadOpts,
): Promise<{ post: RedditPost; comments: RedditThreadComment[] }> {
  const depth = opts.depth ?? 4;
  const limit = opts.limit ?? 200;
  const sub = opts.subreddit.replace(/^r\//, "");
  const params = new URLSearchParams({
    limit: String(limit),
    depth: String(depth),
    raw_json: "1",
  });
  const path = `/r/${encodeURIComponent(sub)}/comments/${encodeURIComponent(
    opts.postId,
  )}?${params}`;
  const data = await redditFetch<
    [Listing<RawThreadPost>, Listing<RawThreadComment>]
  >(path, { signal: opts.signal });

  const rawPost = data?.[0]?.data?.children?.[0]?.data;
  if (!rawPost) {
    throw new Error(`Reddit thread has no post: r/${sub}/${opts.postId}`);
  }
  const post = mapPost(rawPost as unknown as RawPost);

  const flat: RedditThreadComment[] = [];
  function walk(children: Array<{ kind: string; data: RawThreadComment }>): void {
    for (const c of children ?? []) {
      if (c.kind !== "t1") continue;
      const cd = c.data;
      const author = cd.author;
      const body = (cd.body ?? "").trim();
      if (
        body &&
        author &&
        author !== "[deleted]" &&
        author !== "AutoModerator"
      ) {
        flat.push({
          author,
          score: cd.score ?? 0,
          depth: cd.depth ?? 0,
          body,
          permalink: `https://reddit.com${cd.permalink ?? ""}`,
        });
      }
      const reps = cd.replies;
      if (reps && typeof reps === "object") {
        const repChildren =
          (reps as { data?: { children?: Array<{ kind: string; data: RawThreadComment }> } })
            .data?.children ?? [];
        walk(repChildren);
      }
    }
  }
  walk(data?.[1]?.data?.children ?? []);

  flat.sort((a, b) => b.score - a.score);
  return { post, comments: flat };
}
