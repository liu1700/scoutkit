import { z } from "zod";
import { defineTool } from "./types";
import { exaSearch, type ExaResult } from "../clients/exa";
import { tavilySearch, type TavilyResult } from "../clients/tavily";
import { semanticSearch, type SemanticResult } from "../clients/semantic";

/**
 * Semantic/keyword web search via Exa. Returns titled result rows with a
 * URL, an extracted text snippet, and an optional publish date — use it for
 * general web research where neural/semantic ranking is helpful.
 */
export const exaSearchTool = defineTool({
  name: "exa_search",
  description:
    "Search the web with Exa (semantic or keyword). Returns a list of results, each with a title, URL, text snippet, and publish date. Use for general web research and finding relevant pages.",
  inputSchema: z.object({
    query: z.string().describe("The natural-language search query."),
    numResults: z
      .number()
      .int()
      .positive()
      .default(10)
      .describe("Number of results to request (Exa caps the effective value at 10)."),
    maxCharacters: z
      .number()
      .int()
      .positive()
      .default(1000)
      .describe("Maximum characters of text to fetch per result from Exa."),
    type: z
      .enum(["auto", "neural", "keyword"])
      .default("auto")
      .describe("Exa search mode: 'auto', 'neural', or 'keyword'."),
  }),
  execute: async (input): Promise<ExaResult[]> =>
    exaSearch({
      query: input.query,
      numResults: input.numResults,
      maxCharacters: input.maxCharacters,
      type: input.type,
    }),
  tags: ["search", "web", "semantic"],
});

/**
 * Web search via Tavily. Returns scored result rows with a title, URL, and
 * content snippet — use it for relevance-ranked web research, optionally with
 * a deeper search depth or a country bias.
 */
export const tavilySearchTool = defineTool({
  name: "tavily_search",
  description:
    "Search the web with Tavily. Returns a list of results, each with a title, URL, content snippet, and relevance score. Use for relevance-ranked web research; supports basic/advanced depth and country biasing.",
  inputSchema: z.object({
    query: z.string().describe("The search query."),
    maxResults: z
      .number()
      .int()
      .positive()
      .default(10)
      .describe("Maximum number of results to return (capped at 20)."),
    searchDepth: z
      .enum(["basic", "advanced"])
      .default("basic")
      .describe("Search depth: 'basic' (faster) or 'advanced' (deeper)."),
    country: z
      .string()
      .default("united states")
      .describe("Country to bias results toward, e.g. 'united states'."),
  }),
  execute: async (input): Promise<TavilyResult[]> =>
    tavilySearch({
      query: input.query,
      maxResults: input.maxResults,
      searchDepth: input.searchDepth,
      country: input.country,
    }),
  tags: ["search", "web", "semantic"],
});

/**
 * Unified semantic web search that uses Exa as the primary provider with a
 * Tavily fallback. Returns provider-tagged result rows; choose a specific
 * provider or 'auto' to try Exa then fall back to Tavily.
 */
export const semanticSearchTool = defineTool({
  name: "semantic_search",
  description:
    "Unified semantic web search (Exa primary, Tavily fallback). Returns normalized results with a title, URL, text snippet, optional date/score, and the producing provider. Use when you want resilient web search without picking a backend.",
  inputSchema: z.object({
    query: z.string().describe("Free-text query."),
    num: z
      .number()
      .int()
      .positive()
      .default(10)
      .describe("Maximum number of results to request."),
    provider: z
      .enum(["exa", "tavily", "auto"])
      .default("auto")
      .describe(
        "Which backend to use: 'exa' only, 'tavily' only, or 'auto' (try Exa, then fall back to Tavily; providers without a configured key are skipped).",
      ),
  }),
  execute: async (input): Promise<SemanticResult[]> =>
    semanticSearch({
      query: input.query,
      num: input.num,
      provider: input.provider,
    }),
  tags: ["search", "web", "semantic"],
});

/** All web-search tools wrapping the Exa, Tavily, and semantic clients. */
export const webSearchTools = [exaSearchTool, tavilySearchTool, semanticSearchTool];
