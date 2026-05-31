import { z } from "zod";
import { defineTool } from "./types";
import {
  searchTweets,
  getUserLastTweets,
  getListTweets,
  getUserInfo,
} from "../clients/twitter";

/**
 * Search recent or top tweets matching a query via twitterapi.io advanced
 * search. Returns an array of normalized tweets (id, url, text, author,
 * engagement counts, createdAt). Use to find tweets about a topic, keyword,
 * or hashtag.
 */
export const twitterSearchTool = defineTool({
  name: "twitter_search",
  description:
    "Search Twitter/X for tweets matching a query using twitterapi.io advanced search. Returns normalized tweets with author handle, engagement counts (likes, retweets, replies, quotes, views), and timestamps. Use to find tweets about a topic, keyword, or hashtag.",
  inputSchema: z.object({
    query: z
      .string()
      .describe("The search query (keywords, hashtags, or advanced-search operators)."),
    queryType: z
      .enum(["Latest", "Top"])
      .default("Latest")
      .describe("Whether to return the most recent ('Latest') or most popular ('Top') tweets."),
    maxResults: z
      .number()
      .int()
      .positive()
      .default(20)
      .describe("Maximum number of tweets to return."),
    minLikes: z
      .number()
      .int()
      .min(0)
      .default(0)
      .describe("Only include tweets with at least this many likes."),
  }),
  execute: async (input) =>
    searchTweets({
      query: input.query,
      queryType: input.queryType,
      maxResults: input.maxResults,
      minLikes: input.minLikes,
    }),
  tags: ["social"],
});

/**
 * Fetch a specific user's most recent tweets by handle (paginated), optionally
 * only those posted at or after a cutoff timestamp.
 */
export const twitterUserTweetsTool = defineTool({
  name: "twitter_user_tweets",
  description:
    "Fetch a Twitter/X user's most recent tweets by handle. Returns normalized tweets with engagement counts and timestamps. Use to review what a specific account has posted lately, optionally limited to tweets since a given time.",
  inputSchema: z.object({
    userName: z
      .string()
      .describe("The user's Twitter/X handle, without the leading '@'."),
    maxResults: z
      .number()
      .int()
      .positive()
      .default(20)
      .describe("Maximum number of tweets to return."),
    sinceISO: z
      .string()
      .optional()
      .describe(
        "Optional ISO 8601 timestamp; only tweets created at or after this time are returned.",
      ),
  }),
  execute: async (input) =>
    getUserLastTweets({
      userName: input.userName,
      maxResults: input.maxResults,
      sinceISO: input.sinceISO,
    }),
  tags: ["social"],
});

/**
 * Fetch tweets from a Twitter/X list by list ID (paginated), optionally only
 * those posted at or after a cutoff timestamp.
 */
export const twitterListTweetsTool = defineTool({
  name: "twitter_list_tweets",
  description:
    "Fetch tweets from a Twitter/X list by its list ID. Returns normalized tweets with engagement counts and timestamps. Use to monitor a curated list of accounts, optionally limited to tweets since a given time.",
  inputSchema: z.object({
    listId: z.string().describe("The numeric ID of the Twitter/X list to read."),
    maxResults: z
      .number()
      .int()
      .positive()
      .default(20)
      .describe("Maximum number of tweets to return."),
    sinceISO: z
      .string()
      .optional()
      .describe(
        "Optional ISO 8601 timestamp; only tweets created at or after this time are returned.",
      ),
  }),
  execute: async (input) =>
    getListTweets({
      listId: input.listId,
      maxResults: input.maxResults,
      sinceISO: input.sinceISO,
    }),
  tags: ["social"],
});

/**
 * Resolve a Twitter/X user's profile by handle. Returns id, display name,
 * handle, bio, location, follower/following counts, and verification status.
 */
export const twitterUserInfoTool = defineTool({
  name: "twitter_user_info",
  description:
    "Look up a Twitter/X user's profile by handle. Returns the user's id, display name, handle, bio, location, follower and following counts, and verification status. Use to resolve or vet an account.",
  inputSchema: z.object({
    userName: z
      .string()
      .describe("The user's Twitter/X handle, without the leading '@'."),
  }),
  execute: async (input) => getUserInfo({ userName: input.userName }),
  tags: ["social"],
});

/** All Twitter/X tools backed by the twitterapi.io client. */
export const twitterTools = [
  twitterSearchTool,
  twitterUserTweetsTool,
  twitterListTweetsTool,
  twitterUserInfoTool,
];
