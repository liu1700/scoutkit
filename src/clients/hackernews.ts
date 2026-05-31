import { resilientFetch } from "../core/fetch";
import { ApiError } from "../core/errors";

const PROVIDER = "hackernews";
const BASE = "https://hn.algolia.com/api/v1";

/** A single normalized Hacker News search result (comment or story). */
export interface HNHit {
  /** Algolia object id; also the HN item id. */
  id: string;
  /** Story title (falls back to "(untitled)" when absent). */
  title: string;
  /** Canonical HN discussion URL, e.g. https://news.ycombinator.com/item?id=ID. */
  url: string;
  /** The external story URL, if the item links out; otherwise null. */
  storyUrl: string | null;
  /** Comment or story text, truncated to 800 characters. */
  text: string;
  /** Number of points. */
  points: number;
  /** Author username. */
  author: string;
  /** ISO-8601 creation timestamp. */
  createdAt: string;
}

/** Raw Algolia hit shape (only the fields we consume). */
interface AlgoliaHit {
  objectID: string;
  story_title?: string;
  title?: string;
  comment_text?: string;
  story_text?: string;
  url?: string;
  story_url?: string;
  points?: number;
  author: string;
  created_at: string;
}

interface AlgoliaResponse {
  hits: AlgoliaHit[];
  nbHits: number;
}

/** Options for {@link searchHN}. */
export interface SearchHNOptions {
  /** Full-text search query. */
  query: string;
  /**
   * Which item types to return. "all" omits the tags filter entirely.
   * Defaults to "comment".
   */
  tags?: "comment" | "story" | "all";
  /** Maximum number of hits to request (capped at 50). Defaults to 30. */
  num?: number;
  /**
   * "relevance" sorts by popularity via /search; "date" returns the most
   * recent first via /search_by_date. Defaults to "date".
   */
  mode?: "relevance" | "date";
  /** Optional abort signal forwarded to the underlying fetch. */
  signal?: AbortSignal;
}

/**
 * Search Hacker News via the Algolia API. No authentication required.
 *
 * `mode: "relevance"` hits `/search` (by popularity); `mode: "date"` hits
 * `/search_by_date` (most recent first).
 */
export async function searchHN(options: SearchHNOptions): Promise<HNHit[]> {
  const { query, tags = "comment", num = 30, mode = "date", signal } = options;

  const endpoint = mode === "relevance" ? "search" : "search_by_date";
  const url = new URL(`${BASE}/${endpoint}`);
  url.searchParams.set("query", query);
  if (tags !== "all") url.searchParams.set("tags", tags);
  url.searchParams.set("hitsPerPage", String(Math.min(num, 50)));

  const res = await resilientFetch(url.toString(), { method: "GET", signal });
  if (!res.ok) {
    throw new ApiError(PROVIDER, res.status, res.statusText, await res.text());
  }

  const data = (await res.json()) as AlgoliaResponse;

  return data.hits.map((h) => ({
    id: h.objectID,
    title: h.story_title ?? h.title ?? "(untitled)",
    url: `https://news.ycombinator.com/item?id=${h.objectID}`,
    storyUrl: h.story_url ?? h.url ?? null,
    text: (h.comment_text ?? h.story_text ?? "").slice(0, 800),
    points: h.points ?? 0,
    author: h.author,
    createdAt: h.created_at,
  }));
}
