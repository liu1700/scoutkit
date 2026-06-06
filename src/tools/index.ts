/**
 * Tool registry for scoutkit.
 *
 * Aggregates every {@link ScoutTool} from the per-provider tool modules into a
 * single flat list, plus convenient lookups by name and named groups. Adapters
 * (Vercel AI SDK, OpenAI, Anthropic, MCP) consume {@link allTools} or a subset.
 *
 * Re-exports every individual tool and group array so callers can import either
 * the registry (`allTools`, `getTool`) or a specific tool/group directly.
 */

import type { ScoutTool } from "./types";

import { twitterTools } from "./twitter";
import { tweetClawTools } from "./tweetclaw";
import { youtubeTools } from "./youtube";
import { redditTools } from "./reddit";
import { hackernewsTools } from "./hackernews";
import { serperTools } from "./serper";
import { webSearchTools } from "./web-search";
import { tiktokTools } from "./tiktok";

// Re-export every individual tool and group array from each module.
export * from "./twitter";
export * from "./tweetclaw";
export * from "./youtube";
export * from "./reddit";
export * from "./hackernews";
export * from "./serper";
export * from "./web-search";
export * from "./tiktok";

/** Every tool exposed by scoutkit, in provider order. */
export const allTools: ScoutTool[] = [
  ...twitterTools,
  ...tweetClawTools,
  ...youtubeTools,
  ...redditTools,
  ...hackernewsTools,
  ...serperTools,
  ...webSearchTools,
  ...tiktokTools,
];

/** Lookup of every tool keyed by its unique `name`. */
export const toolsByName: Record<string, ScoutTool> = Object.fromEntries(
  allTools.map((tool) => [tool.name, tool]),
);

/** Resolve a single tool by its name, or `undefined` if no such tool exists. */
export function getTool(name: string): ScoutTool | undefined {
  return toolsByName[name];
}

/** The names of every registered tool, in registry order. */
export const toolNames: string[] = allTools.map((tool) => tool.name);

/** Tools grouped by their source provider, for selective registration. */
export const toolGroups = {
  twitter: twitterTools,
  tweetclaw: tweetClawTools,
  youtube: youtubeTools,
  reddit: redditTools,
  hackernews: hackernewsTools,
  serper: serperTools,
  webSearch: webSearchTools,
  tiktok: tiktokTools,
} satisfies Record<string, ScoutTool[]>;
