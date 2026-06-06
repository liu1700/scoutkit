import { describe, expect, it } from "vitest";
import { z } from "zod";
import { allTools, getTool, toolNames, toolsByName } from "../src/tools";

/** The complete, expected set of model-facing tool names for scoutkit. */
const EXPECTED_NAMES = [
  "twitter_search",
  "twitter_user_tweets",
  "twitter_list_tweets",
  "twitter_user_info",
  "tweetclaw_search_tweets",
  "tweetclaw_user_info",
  "youtube_search_channels",
  "youtube_channel_videos",
  "youtube_discover_channels",
  "reddit_search",
  "reddit_subreddit_hot",
  "reddit_thread",
  "hackernews_search",
  "google_search",
  "exa_search",
  "tavily_search",
  "semantic_search",
  "tiktok_profiles",
] as const;

describe("tools registry", () => {
  it("exposes exactly 18 tools", () => {
    expect(allTools).toHaveLength(18);
    expect(EXPECTED_NAMES).toHaveLength(18);
  });

  it("registers every expected tool name (set-equality)", () => {
    expect(new Set(toolNames)).toEqual(new Set(EXPECTED_NAMES));
  });

  it("has unique names", () => {
    const names = allTools.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("every name is valid snake_case", () => {
    for (const tool of allTools) {
      expect(tool.name).toMatch(/^[a-z][a-z0-9_]*$/);
    }
  });

  it("every tool has a non-empty description and an execute function", () => {
    for (const tool of allTools) {
      expect(typeof tool.description).toBe("string");
      expect(tool.description.length).toBeGreaterThan(0);
      expect(typeof tool.execute).toBe("function");
    }
  });

  it("every inputSchema is a zod object schema", () => {
    for (const tool of allTools) {
      const schema = tool.inputSchema as any;
      // A z.object(...) exposes both `.shape` and `.safeParse`.
      expect(schema).toBeInstanceOf(z.ZodObject);
      expect(typeof schema.safeParse).toBe("function");
      expect(schema.shape).toBeTypeOf("object");

      const result = schema.safeParse({});
      expect(result).toBeTypeOf("object");
      expect(typeof result.success).toBe("boolean");
    }
  });

  it("toolsByName maps each name to its tool", () => {
    expect(Object.keys(toolsByName).sort()).toEqual([...EXPECTED_NAMES].sort());
    for (const tool of allTools) {
      expect(toolsByName[tool.name]).toBe(tool);
    }
  });

  it("getTool(name) round-trips every tool", () => {
    for (const tool of allTools) {
      const resolved = getTool(tool.name);
      expect(resolved).toBe(tool);
      expect(resolved?.name).toBe(tool.name);
    }
  });

  it("getTool returns undefined for an unknown name", () => {
    expect(getTool("does_not_exist")).toBeUndefined();
  });
});
