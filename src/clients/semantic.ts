import { exaSearch } from "./exa";
import { tavilySearch } from "./tavily";
import { hasConfig } from "../config/env";

/**
 * One normalized semantic-search hit, unified across the Exa and Tavily
 * providers. The `provider` field records which backend produced the row, and
 * the optional `date`/`score` fields are populated only when the originating
 * provider supplies them (Exa carries a publish date, Tavily a relevance score).
 */
export interface SemanticResult {
  /** Result title. */
  title: string;
  /** Canonical URL of the result. */
  url: string;
  /** Extracted text snippet / content for the result. */
  text: string;
  /** ISO publish date when known (Exa only), else null. */
  date: string | null;
  /** Provider relevance score when known (Tavily only), else null. */
  score: number | null;
  /** Which backend produced this row. */
  provider: "exa" | "tavily";
}

/** Options for {@link semanticSearch}. */
export interface SemanticSearchOptions {
  /** Free-text query. */
  query: string;
  /** Maximum number of results to request (default 10). */
  num?: number;
  /**
   * Which backend(s) to use:
   * - `"exa"`    — Exa only.
   * - `"tavily"` — Tavily only.
   * - `"auto"`   — try Exa, then fall back to Tavily (default). Providers
   *   without a configured API key are skipped.
   */
  provider?: "exa" | "tavily" | "auto";
  /** Forwarded to the underlying fetch for cancellation. */
  signal?: AbortSignal;
}

/**
 * Semantic web search via Exa (primary) with Tavily fallback.
 *
 * Mirrors the reference CLI logic: the providers are tried in order and the
 * first one that returns at least one row wins. In `"auto"` mode a provider
 * whose credential is absent is skipped. If every attempted provider fails,
 * the last error is rethrown.
 */
export async function semanticSearch({
  query,
  num = 10,
  provider = "auto",
  signal,
}: SemanticSearchOptions): Promise<SemanticResult[]> {
  const order: Array<"exa" | "tavily"> =
    provider === "exa" ? ["exa"] : provider === "tavily" ? ["tavily"] : ["exa", "tavily"];

  let rows: SemanticResult[] = [];
  let lastErr: unknown = null;

  for (const p of order) {
    // In auto mode, skip a provider whose key isn't configured.
    if (provider === "auto") {
      const key = p === "exa" ? "exaApiKey" : "tavilyApiKey";
      if (!hasConfig(key)) continue;
    }

    try {
      rows = p === "exa" ? await exa(query, num, signal) : await tavily(query, num, signal);
      if (rows.length) break;
    } catch (err) {
      lastErr = err;
    }
  }

  if (!rows.length && lastErr) throw lastErr;
  return rows;
}

async function exa(query: string, num: number, signal?: AbortSignal): Promise<SemanticResult[]> {
  const res = await exaSearch({ query, numResults: num, signal });
  return res.map((x) => ({
    title: x.title,
    url: x.url,
    text: x.text,
    date: x.publishedDate ?? null,
    score: null,
    provider: "exa" as const,
  }));
}

async function tavily(query: string, num: number, signal?: AbortSignal): Promise<SemanticResult[]> {
  const res = await tavilySearch({ query, maxResults: num, signal });
  return res.map((x) => ({
    title: x.title,
    url: x.url,
    text: x.content,
    date: null,
    score: x.score ?? null,
    provider: "tavily" as const,
  }));
}
