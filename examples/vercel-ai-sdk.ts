/**
 * Vercel AI SDK integration — let an LLM call scoutkit's tools via `generateText`.
 *
 * Run it:
 *   1. Install the AI SDK and a model provider, e.g.:
 *        npm install ai @ai-sdk/openai
 *   2. Set the provider's API key (e.g. OPENAI_API_KEY) plus whatever
 *      scoutkit keys the tools need (SERPER_API_KEY, EXA_API_KEY, ...) in `.env`.
 *   3. npx tsx examples/vercel-ai-sdk.ts   (or: bun run examples/vercel-ai-sdk.ts)
 */

import { generateText } from "ai";
// You must install a provider package and import its factory — e.g. @ai-sdk/openai:
import { openai } from "@ai-sdk/openai";

import { toVercelTools } from "scoutkit";

async function main(): Promise<void> {
  const { text } = await generateText({
    model: openai("gpt-4o"),
    // Spreads every scoutkit tool (Google/Exa/Reddit/HN/YouTube/Twitter/TikTok)
    // into the AI SDK tool set. Pass an array to expose only a subset.
    tools: toVercelTools(),
    // Let the model take multiple tool-calling turns before answering.
    maxSteps: 5,
    prompt:
      "Search Hacker News and the web for what people are saying about " +
      "small local LLMs this month, then summarize the top takeaways.",
  });

  console.log(text);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
