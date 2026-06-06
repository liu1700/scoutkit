import { z } from "zod";
import { tweetClawSearchTweets, tweetClawUserInfo } from "../clients/tweetclaw";
import { defineTool } from "./types";

/**
 * Search public X/Twitter posts through Xquik, the API surface used by
 * TweetClaw's OpenClaw plugin. Returns normalized tweets with author handles,
 * engagement counts, URLs, and timestamps.
 */
export const tweetClawSearchTweetsTool = defineTool({
  name: "tweetclaw_search_tweets",
  description:
    "Search X/Twitter tweets through the TweetClaw/Xquik read path. Returns normalized tweets with author handle, engagement counts, URL, and timestamp. Use when a Scoutkit agent has XQUIK_API_KEY or when matching an OpenClaw TweetClaw workflow.",
  inputSchema: z.object({
    query: z
      .string()
      .describe("The X/Twitter search query (keywords, hashtags, or X search operators)."),
    maxResults: z
      .number()
      .int()
      .positive()
      .default(20)
      .describe("Maximum number of tweets to return."),
  }),
  execute: async (input) =>
    tweetClawSearchTweets({
      query: input.query,
      maxResults: input.maxResults,
    }),
  tags: ["social", "openclaw"],
});

/** Look up an X/Twitter profile through Xquik's TweetClaw-compatible path. */
export const tweetClawUserInfoTool = defineTool({
  name: "tweetclaw_user_info",
  description:
    "Look up an X/Twitter profile through the TweetClaw/Xquik read path. Returns id, display name, handle, bio, follower counts, following counts, and verification status.",
  inputSchema: z.object({
    userName: z
      .string()
      .describe("The user's X/Twitter handle, with or without the leading '@'."),
  }),
  execute: async (input) => tweetClawUserInfo({ userName: input.userName }),
  tags: ["social", "openclaw"],
});

/** TweetClaw-compatible X/Twitter tools backed by Xquik. */
export const tweetClawTools = [tweetClawSearchTweetsTool, tweetClawUserInfoTool];
