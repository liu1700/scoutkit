import { z } from "zod";
import { defineTool } from "./types";
import { searchHN } from "../clients/hackernews";

/**
 * Search Hacker News (via the Algolia API, no auth required) for comments
 * and/or stories matching a full-text query. Returns an array of hits with
 * title, HN discussion URL, external story URL, text snippet, points, author,
 * and creation timestamp. Use it to find discussion, sentiment, or news on a
 * topic from the HN community.
 */
export const hackernewsSearchTool = defineTool({
  name: "hackernews_search",
  description:
    "Search Hacker News for comments and/or stories matching a full-text query (via Algolia, no auth). Returns hits with title, HN discussion URL, external story URL, a text snippet, points, author, and creation timestamp.",
  inputSchema: z.object({
    query: z.string().describe("Full-text search query."),
    tags: z
      .enum(["comment", "story", "all"])
      .default("comment")
      .describe(
        'Which item types to return: "comment", "story", or "all" (omits the type filter).',
      ),
    num: z
      .number()
      .int()
      .positive()
      .max(50)
      .default(30)
      .describe("Maximum number of hits to request (capped at 50)."),
    mode: z
      .enum(["relevance", "date"])
      .default("date")
      .describe(
        '"relevance" sorts by popularity via /search; "date" returns the most recent first via /search_by_date.',
      ),
  }),
  execute: async (input) => searchHN(input),
  tags: ["news", "forum"],
});

/** All Hacker News tools, grouped for registration. */
export const hackernewsTools = [hackernewsSearchTool];
