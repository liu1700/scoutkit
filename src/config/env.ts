import { config as loadDotenv } from "dotenv";
import { MissingKeyError } from "../core/errors";

/**
 * Central credential resolution.
 *
 * Resolution order for every key:  configure() override  →  primary env var  →
 * back-compat alias env var.  `.env` is loaded lazily on first access (so apps
 * that set process.env themselves, or run on edge runtimes, are unaffected).
 *
 * Keys are NEVER hardcoded anywhere in scoutkit — clients ask this module for
 * their credential and throw a clear MissingKeyError if it is absent.
 */

let dotenvLoaded = false;
function ensureDotenv(): void {
  if (!dotenvLoaded) {
    // Quiet, non-overriding: never clobber a var the host already set.
    loadDotenv({ override: false });
    dotenvLoaded = true;
  }
}

function readEnv(name: string): string | undefined {
  ensureDotenv();
  const v = process.env[name];
  return v && v.trim() ? v.trim() : undefined;
}

export interface ScoutkitConfig {
  /** twitterapi.io key. Env: TWITTERAPI_KEY (alias: TWITTER_API_KEY). */
  twitterApiKey?: string;
  /** YouTube Data API v3 key. Env: YOUTUBE_API_KEY. */
  youtubeApiKey?: string;
  /** Serper key. Env: SERPER_API_KEY. */
  serperApiKey?: string;
  /** Exa key. Env: EXA_API_KEY. */
  exaApiKey?: string;
  /** Tavily key. Env: TAVILY_API_KEY. */
  tavilyApiKey?: string;
  /** Apify token. Env: APIFY_TOKEN (alias: APIFY_API_TOKEN). */
  apifyToken?: string;
  /** Reddit OAuth client id. Env: REDDIT_CLIENT_ID. */
  redditClientId?: string;
  /** Reddit OAuth client secret. Env: REDDIT_CLIENT_SECRET. */
  redditClientSecret?: string;
  /** Reddit User-Agent string. Env: REDDIT_USER_AGENT. */
  redditUserAgent?: string;
  /** Xquik API key for TweetClaw-compatible X/Twitter reads. Env: XQUIK_API_KEY. */
  xquikApiKey?: string;
  /** Optional Xquik-compatible API base URL. Env: XQUIK_BASE_URL. */
  xquikBaseUrl?: string;
}

let overrides: Partial<ScoutkitConfig> = {};

/**
 * Programmatically set/override credentials (merged over previous calls).
 * Anything you set here wins over environment variables — handy for tests,
 * multi-tenant servers, or bring-your-own-key flows.
 */
export function configure(config: Partial<ScoutkitConfig>): void {
  overrides = { ...overrides, ...config };
}

/** Clear all programmatic overrides (mainly for tests). */
export function resetConfig(): void {
  overrides = {};
}

/** Snapshot of every resolved credential (override → env → alias). */
export function getConfig(): ScoutkitConfig {
  return {
    twitterApiKey:
      overrides.twitterApiKey ?? readEnv("TWITTERAPI_KEY") ?? readEnv("TWITTER_API_KEY"),
    youtubeApiKey: overrides.youtubeApiKey ?? readEnv("YOUTUBE_API_KEY"),
    serperApiKey: overrides.serperApiKey ?? readEnv("SERPER_API_KEY"),
    exaApiKey: overrides.exaApiKey ?? readEnv("EXA_API_KEY"),
    tavilyApiKey: overrides.tavilyApiKey ?? readEnv("TAVILY_API_KEY"),
    apifyToken: overrides.apifyToken ?? readEnv("APIFY_TOKEN") ?? readEnv("APIFY_API_TOKEN"),
    redditClientId: overrides.redditClientId ?? readEnv("REDDIT_CLIENT_ID"),
    redditClientSecret: overrides.redditClientSecret ?? readEnv("REDDIT_CLIENT_SECRET"),
    redditUserAgent: overrides.redditUserAgent ?? readEnv("REDDIT_USER_AGENT"),
    xquikApiKey: overrides.xquikApiKey ?? readEnv("XQUIK_API_KEY"),
    xquikBaseUrl: overrides.xquikBaseUrl ?? readEnv("XQUIK_BASE_URL"),
  };
}

/** Map each config key to the env var name shown in error messages. */
const ENV_NAME: Record<keyof ScoutkitConfig, string> = {
  twitterApiKey: "TWITTERAPI_KEY",
  youtubeApiKey: "YOUTUBE_API_KEY",
  serperApiKey: "SERPER_API_KEY",
  exaApiKey: "EXA_API_KEY",
  tavilyApiKey: "TAVILY_API_KEY",
  apifyToken: "APIFY_TOKEN",
  redditClientId: "REDDIT_CLIENT_ID",
  redditClientSecret: "REDDIT_CLIENT_SECRET",
  redditUserAgent: "REDDIT_USER_AGENT",
  xquikApiKey: "XQUIK_API_KEY",
  xquikBaseUrl: "XQUIK_BASE_URL",
};

/** Resolve a single required credential or throw a clear MissingKeyError. */
export function requireConfig(key: keyof ScoutkitConfig): string {
  const value = getConfig()[key];
  if (!value) throw new MissingKeyError(ENV_NAME[key], key);
  return value;
}

/** True when a credential is present (handy for capability checks / fallbacks). */
export function hasConfig(key: keyof ScoutkitConfig): boolean {
  return Boolean(getConfig()[key]);
}
