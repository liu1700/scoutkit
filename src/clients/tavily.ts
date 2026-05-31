import { requireConfig } from "../config/env";
import { resilientFetch } from "../core/fetch";
import { ApiError } from "../core/errors";

/** A single normalized result from the Tavily search API. */
export interface TavilyResult {
  /** Page title. */
  title: string;
  /** Result URL. */
  url: string;
  /** Extracted page content snippet (empty string when absent). */
  content: string;
  /** Tavily relevance score for the result. */
  score: number;
}

/** Options for {@link tavilySearch}. */
export interface TavilySearchOptions {
  /** The search query. */
  query: string;
  /** Maximum number of results to return. Capped at 20. Default 10. */
  maxResults?: number;
  /** Search depth: "basic" (faster) or "advanced" (deeper). Default "basic". */
  searchDepth?: "basic" | "advanced";
  /** Country to bias results toward. Default "united states". */
  country?: string;
  /** Optional abort signal forwarded to the underlying request. */
  signal?: AbortSignal;
}

/** Raw shape of the Tavily `/search` response we depend on. */
interface TavilyApiResponse {
  results: Array<{
    title: string;
    url: string;
    content?: string;
    score: number;
  }>;
}

/**
 * Semantic web search via the Tavily API.
 *
 * Posts to `https://api.tavily.com/search` with a Bearer token from config and
 * returns normalized {@link TavilyResult} rows.
 */
export async function tavilySearch({
  query,
  maxResults = 10,
  searchDepth = "basic",
  country = "united states",
  signal,
}: TavilySearchOptions): Promise<TavilyResult[]> {
  const res = await resilientFetch("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${requireConfig("tavilyApiKey")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query,
      search_depth: searchDepth,
      max_results: Math.min(maxResults, 20),
      country,
    }),
    signal,
  });

  if (!res.ok) {
    throw new ApiError("tavily", res.status, res.statusText, await res.text());
  }

  const data = (await res.json()) as TavilyApiResponse;
  return data.results.map((x) => ({
    title: x.title,
    url: x.url,
    content: x.content ?? "",
    score: x.score,
  }));
}
