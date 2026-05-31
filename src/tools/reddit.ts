// src/tools/reddit.ts
//
// Agent tools wrapping the Reddit OAuth client (../clients/reddit). These
// expose subreddit search, hot listings, and full thread retrieval to an LLM.

import { z } from "zod";
import { defineTool } from "./types";
import {
  redditSearch,
  fetchHotPosts,
  getThread,
  type RedditSort,
  type RedditTimeFilter,
} from "../clients/reddit";

const REDDIT_TAGS = ["social", "forum"];

/** Sort orders accepted by Reddit's search endpoint. */
const redditSortEnum = z.enum([
  "relevance",
  "hot",
  "new",
  "top",
  "rising",
] satisfies [RedditSort, ...RedditSort[]]);

/** Time windows accepted by Reddit's search endpoint. */
const redditTimeFilterEnum = z.enum([
  "hour",
  "day",
  "week",
  "month",
  "year",
  "all",
] satisfies [RedditTimeFilter, ...RedditTimeFilter[]]);

/**
 * Search posts within a single subreddit. Returns an array of normalized
 * Reddit posts (title, author, score, comment count, permalink, self text).
 * Use when you need recent or top discussion about a topic in a known
 * community.
 */
export const redditSearchTool = defineTool({
  name: "reddit_search",
  description:
    "Search posts within a single subreddit and return normalized Reddit posts (title, author, score, comment count, permalink, self text). Use to find discussion about a topic in a known community.",
  inputSchema: z.object({
    subreddit: z
      .string()
      .describe("Subreddit name to search within, without the 'r/' prefix (e.g. 'programming')."),
    query: z.string().describe("Search query string to match against posts in the subreddit."),
    sort: redditSortEnum
      .default("relevance")
      .describe("Sort order for results: relevance, hot, new, top, or rising."),
    timeFilter: redditTimeFilterEnum
      .default("all")
      .describe("Time window to restrict results to: hour, day, week, month, year, or all."),
    limit: z
      .number()
      .int()
      .min(1)
      .max(100)
      .default(25)
      .describe("Maximum number of posts to return (1-100)."),
  }),
  execute: async (input) =>
    redditSearch({
      subreddit: input.subreddit,
      query: input.query,
      sort: input.sort,
      timeFilter: input.timeFilter,
      limit: input.limit,
    }),
  tags: REDDIT_TAGS,
});

/**
 * Fetch the current hot posts from a subreddit's /hot listing. Returns the
 * same normalized post shape as reddit_search. Use to see what is trending in
 * a community right now.
 */
export const redditSubredditHotTool = defineTool({
  name: "reddit_subreddit_hot",
  description:
    "Fetch the current hot posts from a subreddit's /hot listing, returning normalized Reddit posts. Use to see what is trending in a community right now.",
  inputSchema: z.object({
    subreddit: z
      .string()
      .describe("Subreddit name to fetch hot posts from, without the 'r/' prefix (e.g. 'technology')."),
    limit: z
      .number()
      .int()
      .min(1)
      .max(100)
      .default(25)
      .describe("Maximum number of hot posts to return (1-100)."),
  }),
  execute: async (input) =>
    fetchHotPosts(input.subreddit, { limit: input.limit }),
  tags: REDDIT_TAGS,
});

/**
 * Fetch a single Reddit thread: the post plus its recursively flattened top
 * comments, sorted by score descending. Use when you need to read the actual
 * discussion and replies on a specific post.
 */
export const redditThreadTool = defineTool({
  name: "reddit_thread",
  description:
    "Fetch a single Reddit thread: the post plus its recursively flattened top comments (sorted by score). Use to read the actual discussion on a specific post.",
  inputSchema: z.object({
    subreddit: z
      .string()
      .describe("Subreddit name the post belongs to, without the 'r/' prefix (e.g. 'science')."),
    postId: z
      .string()
      .describe("Reddit post id (the base-36 id from the post URL, e.g. 'abc123')."),
    depth: z
      .number()
      .int()
      .min(1)
      .default(4)
      .describe("Comment tree depth to request (how many nested reply levels to fetch)."),
    limit: z
      .number()
      .int()
      .min(1)
      .default(200)
      .describe("Maximum number of comments to request for the thread."),
  }),
  execute: async (input) =>
    getThread({
      subreddit: input.subreddit,
      postId: input.postId,
      depth: input.depth,
      limit: input.limit,
    }),
  tags: REDDIT_TAGS,
});

/** All Reddit tools, grouped for bulk registration. */
export const redditTools = [
  redditSearchTool,
  redditSubredditHotTool,
  redditThreadTool,
];
