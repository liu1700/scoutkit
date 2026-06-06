/**
 * Barrel file for the scoutkit provider clients.
 *
 * Re-exports every public function and type from each client module so callers
 * can `import { searchTweets, exaSearch, ... } from "scoutkit/clients"` without
 * reaching into individual files.
 *
 * Export names are unique across all ten modules, so a flat `export *` per
 * module is collision-free.
 */

export * from "./twitter";
export * from "./tweetclaw";
export * from "./youtube";
export * from "./reddit";
export * from "./hackernews";
export * from "./serper";
export * from "./exa";
export * from "./tavily";
export * from "./semantic";
export * from "./apify";
