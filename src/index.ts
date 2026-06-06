/**
 * scoutkit — root public API barrel.
 *
 * Ready-to-use, tool-call-wrapped data-source clients for AI agents
 * (Twitter/X, TweetClaw/Xquik, YouTube, Reddit, Hacker News, Google SERP,
 * Exa, Tavily, Apify),
 * a framework-agnostic tool registry, and adapters for the Vercel AI SDK,
 * OpenAI, Anthropic, and MCP.
 *
 * Everything a consumer needs is re-exported from here:
 *
 *   import { configure, allTools, searchTweets, ApiError } from "scoutkit";
 */

// ── Configuration ────────────────────────────────────────────────────────────
// Credential resolution: configure()/getConfig()/hasConfig()/requireConfig()/
// resetConfig() and the ScoutkitConfig shape.
export {
  configure,
  getConfig,
  hasConfig,
  requireConfig,
  resetConfig,
  type ScoutkitConfig,
} from "./config/env";

// ── Core: errors ─────────────────────────────────────────────────────────────
// ScoutkitError (catch-all base), MissingKeyError, ApiError.
export { ScoutkitError, MissingKeyError, ApiError } from "./core/errors";

// ── Core: HTTP + timing ──────────────────────────────────────────────────────
// resilientFetch (retrying, timeout-bounded fetch) and the runtime-agnostic
// sleep helper used in place of Bun.sleep.
export { resilientFetch, type ResilientFetchOptions } from "./core/fetch";
export { sleep } from "./core/sleep";

// ── Provider clients ─────────────────────────────────────────────────────────
// Every client function and its normalized return type (collision-free across
// the nine client modules).
export * from "./clients/index";

// ── Tool registry ────────────────────────────────────────────────────────────
// allTools / toolsByName / getTool / toolNames / toolGroups plus every
// individual tool and per-provider group array.
export * from "./tools/index";

// The ScoutTool shape and the defineTool() helper live in tools/types and are
// not re-exported by tools/index, so surface them explicitly here.
export { type ScoutTool, defineTool } from "./tools/types";

// ── Framework adapters ───────────────────────────────────────────────────────
// Turn ScoutTool[] into each framework's native tool/server representation.
// Each adapter module exports a uniquely-named converter, so star re-export is
// collision-free.
export * from "./adapters/vercel-ai";
export * from "./adapters/openai";
export * from "./adapters/anthropic";
export * from "./adapters/mcp";
