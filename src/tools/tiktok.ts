/**
 * TikTok tools — wrap the Apify `apidojo/tiktok-profile-scraper` client.
 */

import { z } from "zod";
import { defineTool } from "./types";
import { scrapeTiktokProfiles, type TiktokPost } from "../clients/apify";

/**
 * Fetch recent posts for one or more TikTok profiles by username. Returns a flat
 * list of posts, each carrying engagement metrics (views, likes, comments,
 * shares), hashtags, upload time, post URL, and the authoring channel's metadata.
 */
export const tiktokProfilesTool = defineTool({
  name: "tiktok_profiles",
  description:
    "Fetch recent TikTok posts for one or more profiles by username. Returns each post's engagement metrics (views, likes, comments, shares), hashtags, upload time, post URL, and the authoring channel's profile metadata.",
  inputSchema: z.object({
    usernames: z
      .array(z.string())
      .min(1)
      .describe("TikTok usernames to scrape (no leading @)."),
    maxItemsPerProfile: z
      .number()
      .int()
      .positive()
      .default(10)
      .describe("Maximum number of recent posts to pull per profile."),
  }),
  execute: async (input): Promise<TiktokPost[]> =>
    scrapeTiktokProfiles({
      usernames: input.usernames,
      maxItemsPerProfile: input.maxItemsPerProfile,
    }),
  tags: ["social", "video"],
});

/** All TikTok tools in this file. */
export const tiktokTools = [tiktokProfilesTool];
