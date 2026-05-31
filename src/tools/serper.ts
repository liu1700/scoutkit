import { z } from "zod";
import { defineTool } from "./types";
import { googleSearch, type SerperResult } from "../clients/serper";

/**
 * Google web search via the Serper API. Use this to find current web pages,
 * news, and articles for a query; returns an array of organic results, each
 * with `title`, `url`, `snippet`, and `date` (or `null`).
 */
export const googleSearchTool = defineTool({
  name: "google_search",
  description:
    "Run a Google web search via Serper and return organic results (title, url, snippet, date). Use it to find current web pages, articles, and news relevant to a query.",
  inputSchema: z.object({
    query: z.string().describe("The search query string to send to Google."),
    num: z
      .number()
      .int()
      .min(1)
      .max(20)
      .default(10)
      .describe("Maximum number of results to return (capped at 20 by the API)."),
    time: z
      .string()
      .optional()
      .describe(
        "Optional time-range filter, e.g. 'qdr:d' (past day), 'qdr:w' (past week), 'qdr:m' (past month), 'qdr:y' (past year).",
      ),
    gl: z
      .string()
      .default("us")
      .describe("Geo-location (country) code, e.g. 'us', 'gb'."),
    hl: z
      .string()
      .default("en")
      .describe("UI language code, e.g. 'en', 'es'."),
  }),
  execute: async (input): Promise<SerperResult[]> => googleSearch(input),
  tags: ["search", "web"],
});

/** All Serper-backed tools. */
export const serperTools = [googleSearchTool];
