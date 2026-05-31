import { requireConfig } from "../config/env";
import { resilientFetch } from "../core/fetch";
import { ApiError } from "../core/errors";

/** Provider label used in errors thrown by this client. */
const PROVIDER = "exa";

/** A single normalized Exa search result. */
export interface ExaResult {
  /** Page/document title. */
  title: string;
  /** Canonical URL of the result. */
  url: string;
  /** Extracted text snippet (truncated to 600 characters). */
  text: string;
  /** ISO publish date, or null when Exa does not provide one. */
  publishedDate: string | null;
}

/** Options for {@link exaSearch}. */
export interface ExaSearchOptions {
  /** The natural-language search query. */
  query: string;
  /** Number of results to request (Exa caps the effective value at 10). Default 10. */
  numResults?: number;
  /** Maximum characters of text to fetch per result from Exa. Default 1000. */
  maxCharacters?: number;
  /** Exa search mode. Default "auto". */
  type?: "auto" | "neural" | "keyword";
  /** Optional abort signal forwarded to the underlying request. */
  signal?: AbortSignal;
}

/** Raw shape of the Exa `/search` response we depend on. */
interface ExaSearchResponse {
  results: Array<{
    title: string;
    url: string;
    publishedDate: string | null;
    text: string | null;
  }>;
}

/**
 * Semantic/keyword web search via Exa.
 *
 * POSTs to `https://api.exa.ai/search` with the configured `exaApiKey` and
 * returns the normalized result list. `numResults` is clamped to Exa's
 * effective maximum of 10, and each result's text is truncated to 600
 * characters.
 */
export async function exaSearch(options: ExaSearchOptions): Promise<ExaResult[]> {
  const {
    query,
    numResults = 10,
    maxCharacters = 1000,
    type = "auto",
    signal,
  } = options;

  const apiKey = requireConfig("exaApiKey");

  const res = await resilientFetch("https://api.exa.ai/search", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query,
      type,
      numResults: Math.min(numResults, 10),
      contents: { text: { maxCharacters } },
    }),
    signal,
  });

  if (!res.ok) {
    throw new ApiError(PROVIDER, res.status, res.statusText, await res.text());
  }

  const data = (await res.json()) as ExaSearchResponse;

  return data.results.map((r) => ({
    title: r.title,
    url: r.url,
    text: (r.text ?? "").slice(0, 600),
    publishedDate: r.publishedDate ?? null,
  }));
}
