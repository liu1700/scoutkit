/**
 * OpenAI function calling — one full tool-calling round-trip.
 *
 * The model decides which scoutkit tool to call, we run it with
 * `dispatchToolCall`, feed the result back, and let the model answer.
 *
 * Run it:
 *   1. npm install openai
 *   2. Set OPENAI_API_KEY plus whatever scoutkit keys the chosen tools need
 *      (SERPER_API_KEY, EXA_API_KEY, ...) in `.env`.
 *   3. npx tsx examples/openai-function-calling.ts
 *      (or: bun run examples/openai-function-calling.ts)
 */

import OpenAI from "openai";

import { toOpenAITools, dispatchToolCall } from "scoutkit";

async function main(): Promise<void> {
  const openai = new OpenAI();

  // Conversation state we keep appending to.
  const messages: any[] = [
    {
      role: "user",
      content: "What are the top Hacker News stories about WebGPU right now?",
    },
  ];

  // First call: expose all scoutkit tools so the model can pick one.
  const first = await openai.chat.completions.create({
    model: "gpt-4o",
    messages,
    tools: toOpenAITools(),
  });

  const assistantMessage = first.choices[0].message;
  messages.push(assistantMessage);

  // Run every tool the model asked for and append each result as a `tool` message.
  for (const call of assistantMessage.tool_calls ?? []) {
    // `call.function.arguments` is a JSON string; dispatchToolCall parses,
    // validates against the tool's Zod schema, and executes it.
    const result = await dispatchToolCall(call.function.name, call.function.arguments);
    messages.push({
      role: "tool",
      tool_call_id: call.id,
      content: JSON.stringify(result),
    });
  }

  // Second call: the model now sees the tool output and writes the final answer.
  const second = await openai.chat.completions.create({
    model: "gpt-4o",
    messages,
  });

  console.log(second.choices[0].message.content);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
