/**
 * Agent tools wrapping the YouTube Data API v3 client (`../clients/youtube`).
 *
 * Exposes keyword-driven channel discovery as framework-agnostic
 * {@link ScoutTool}s: searching for channels, listing a channel's recent
 * uploads, and an end-to-end discover-and-hydrate call.
 */

import { z } from "zod";
import { defineTool } from "./types";
import {
  searchChannels,
  getChannelVideos,
  discoverChannels,
  type YoutubeVideo,
  type YoutubeChannelProfile,
} from "../clients/youtube";

/** Searches YouTube for channels matching a free-text query, returning channel IDs. */
export const youtubeSearchChannelsTool = defineTool({
  name: "youtube_search_channels",
  description:
    "Search YouTube for channels matching a free-text query. Returns an array of matching channel IDs (e.g. 'UC...'), which can be hydrated or used to fetch videos.",
  inputSchema: z.object({
    query: z.string().describe("Free-text search query for finding channels."),
    maxResults: z
      .number()
      .int()
      .positive()
      .default(10)
      .describe("Maximum number of channel IDs to return. Defaults to 10."),
  }),
  execute: async (input): Promise<string[]> =>
    searchChannels({ query: input.query, maxResults: input.maxResults }),
  tags: ["video", "social"],
});

/** Fetches recent videos from a channel's uploads playlist. */
export const youtubeChannelVideosTool = defineTool({
  name: "youtube_channel_videos",
  description:
    "Fetch recent videos from a channel's uploads playlist. Returns an array of videos with title, description, publish time, and watch URL.",
  inputSchema: z.object({
    playlistId: z
      .string()
      .describe(
        "The uploads playlist ID for the channel (the channel's `uploadsPlaylistId`).",
      ),
    maxResults: z
      .number()
      .int()
      .positive()
      .default(5)
      .describe("Maximum number of videos to return. Defaults to 5."),
  }),
  execute: async (input): Promise<YoutubeVideo[]> =>
    getChannelVideos({ playlistId: input.playlistId, maxResults: input.maxResults }),
  tags: ["video", "social"],
});

/** End-to-end discovery: search channels for a query and attach recent uploads. */
export const youtubeDiscoverChannelsTool = defineTool({
  name: "youtube_discover_channels",
  description:
    "Discover YouTube channels for a query and hydrate each one with stats plus its most recent uploads. Returns an array of channel profiles, each including subscriber count, description, and recent videos.",
  inputSchema: z.object({
    query: z.string().describe("Free-text search query for discovering channels."),
    maxChannels: z
      .number()
      .int()
      .positive()
      .default(10)
      .describe("Maximum number of channels to discover. Defaults to 10."),
    videosPerChannel: z
      .number()
      .int()
      .positive()
      .default(5)
      .describe("Number of recent videos to fetch per channel. Defaults to 5."),
  }),
  execute: async (input): Promise<YoutubeChannelProfile[]> =>
    discoverChannels({
      query: input.query,
      maxChannels: input.maxChannels,
      videosPerChannel: input.videosPerChannel,
    }),
  tags: ["video", "social"],
});

/** All YouTube tools defined in this file. */
export const youtubeTools = [
  youtubeSearchChannelsTool,
  youtubeChannelVideosTool,
  youtubeDiscoverChannelsTool,
];
