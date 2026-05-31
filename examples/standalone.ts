/**
 * Standalone client usage — call scoutkit's data-source clients directly,
 * no LLM or agent framework involved.
 *
 * Run it:
 *   1. Copy `.env.example` to `.env` and fill in the keys you have
 *      (SERPER_API_KEY for googleSearch, EXA_API_KEY / TAVILY_API_KEY for
 *      semanticSearch, REDDIT_CLIENT_ID + REDDIT_CLIENT_SECRET +
 *      REDDIT_USER_AGENT for redditSearch). searchHN needs no key.
 *   2. npx tsx examples/standalone.ts      (or: bun run examples/standalone.ts)
 */

import { googleSearch, semanticSearch, searchHN, redditSearch } from "scoutkit";

async function main(): Promise<void> {
  // Google SERP via Serper — needs SERPER_API_KEY.
  const google = await googleSearch({ query: "open source AI agents", num: 3 });
  console.log("\n# Google (Serper)");
  for (const r of google) console.log(`- ${r.title} — ${r.url}`);

  // Semantic web search via Exa (primary) with Tavily fallback —
  // needs EXA_API_KEY and/or TAVILY_API_KEY.
  const semantic = await semanticSearch({
    query: "best practices for retrieval augmented generation",
    num: 3,
    provider: "auto",
  });
  console.log("\n# Semantic (Exa/Tavily)");
  for (const r of semantic) console.log(`- [${r.provider}] ${r.title} — ${r.url}`);

  // Hacker News via Algolia — no API key required.
  const hn = await searchHN({ query: "rust", tags: "story", mode: "relevance", num: 3 });
  console.log("\n# Hacker News");
  for (const h of hn) console.log(`- ${h.title} (${h.points} pts) — ${h.url}`);

  // Reddit search within a subreddit — needs Reddit OAuth credentials.
  const reddit = await redditSearch({
    subreddit: "MachineLearning",
    query: "transformers",
    sort: "relevance",
    timeFilter: "year",
    limit: 3,
  });
  console.log("\n# Reddit (r/MachineLearning)");
  for (const p of reddit) console.log(`- ${p.title} (${p.score} ups) — ${p.permalink}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
