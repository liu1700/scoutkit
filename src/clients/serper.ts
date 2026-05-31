import { requireConfig } from "../config/env";
import { resilientFetch } from "../core/fetch";
import { ApiError } from "../core/errors";

const PROVIDER = "serper";
const ENDPOINT = "https://google.serper.dev/search";

/** A single normalized Google organic search result from Serper. */
export interface SerperResult {
  /** Result title. */
  title: string;
  /** Result URL (Serper's `link` field). */
  url: string;
  /** Snippet, truncated to 300 characters. */
  snippet: string;
  /** Publication date when Serper provides one, else `null`. */
  date: string | null;
}

/** Options for {@link googleSearch}. */
export interface GoogleSearchOptions {
  /** The search query string. */
  query: string;
  /** Max results to return (capped at 20 by the API). Default 10. */
  num?: number;
  /** Time-range filter, e.g. `qdr:d`, `qdr:w`, `qdr:m`, `qdr:y`. */
  time?: string;
  /** Geo-location (country) code. Default `"us"`. */
  gl?: string;
  /** UI language code. Default `"en"`. */
  hl?: string;
  /** Optional abort signal forwarded to the underlying fetch. */
  signal?: AbortSignal;
}

/** Shape of the raw Serper `/search` response we read from. */
interface SerperSearchResponse {
  organic?: Array<{
    title: string;
    link: string;
    snippet?: string;
    date?: string;
  }>;
}

/**
 * Run a Google search via the Serper API and return normalized organic results.
 *
 * POSTs to `https://google.serper.dev/search` with the configured Serper key.
 */
export async function googleSearch({
  query,
  num = 10,
  time,
  gl = "us",
  hl = "en",
  signal,
}: GoogleSearchOptions): Promise<SerperResult[]> {
  const apiKey = requireConfig("serperApiKey");

  const body: Record<string, unknown> = {
    q: query,
    num: Math.min(num, 20),
    gl,
    hl,
  };
  if (time) body.tbs = time;

  const res = await resilientFetch(ENDPOINT, {
    method: "POST",
    headers: {
      "X-API-KEY": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    throw new ApiError(PROVIDER, res.status, res.statusText, await res.text());
  }

  const data = (await res.json()) as SerperSearchResponse;

  return (data.organic ?? []).map((o) => ({
    title: o.title,
    url: o.link,
    snippet: (o.snippet ?? "").slice(0, 300),
    date: o.date ?? null,
  }));
}
