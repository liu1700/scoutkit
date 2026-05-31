/**
 * OpenAI adapter.
 *
 * Turns scoutkit's framework-agnostic {@link ScoutTool}s into the shape the
 * OpenAI Chat Completions API expects for its `tools[]` parameter, and provides
 * a dispatcher to run a tool when the model emits a `tool_call`.
 *
 * @example
 * ```ts
 * import OpenAI from "openai";
 * import { toOpenAITools, dispatchToolCall } from "scoutkit/adapters/openai";
 *
 * const openai = new OpenAI();
 * const completion = await openai.chat.completions.create({
 *   model: "gpt-4o",
 *   messages,
 *   tools: toOpenAITools(),
 * });
 *
 * const message = completion.choices[0].message;
 * for (const call of message.tool_calls ?? []) {
 *   // call.function.arguments arrives as a JSON string from the API.
 *   const result = await dispatchToolCall(call.function.name, call.function.arguments);
 *   messages.push({
 *     role: "tool",
 *     tool_call_id: call.id,
 *     content: JSON.stringify(result),
 *   });
 * }
 * ```
 */

import { zodToJsonSchema } from "zod-to-json-schema";

import { allTools } from "../tools";
import type { ScoutTool } from "../tools/types";

/** A single entry in the OpenAI Chat Completions `tools[]` array. */
export interface OpenAITool {
  type: "function";
  function: {
    /** The tool's unique, model-facing name. */
    name: string;
    /** Human/model-readable description of when to call the tool. */
    description: string;
    /** JSON Schema (draft-07) describing the tool's arguments. */
    parameters: Record<string, unknown>;
  };
}

/**
 * Convert scoutkit tools into OpenAI Chat Completions `tools[]` entries.
 *
 * Each tool's Zod `inputSchema` is converted to a self-contained JSON Schema
 * (no `$ref`s, draft-07) suitable for the `parameters` field.
 *
 * @param tools Tools to expose; defaults to the full {@link allTools} registry.
 */
export function toOpenAITools(tools: ScoutTool[] = allTools): OpenAITool[] {
  return tools.map((tool) => {
    const schema = zodToJsonSchema(tool.inputSchema, {
      $refStrategy: "none",
      target: "jsonSchema7",
    });
    delete (schema as any).$schema;

    return {
      type: "function",
      function: {
        name: tool.name,
        description: tool.description,
        parameters: schema as Record<string, unknown>,
      },
    };
  });
}

/**
 * Execute a scoutkit tool in response to an OpenAI `tool_call`.
 *
 * Looks up the tool by name (throws if unknown), parses `args` from JSON when
 * it is a string (the API delivers `call.function.arguments` as a string),
 * validates the arguments against the tool's `inputSchema`, and runs it.
 *
 * @param name  The tool name, e.g. `call.function.name`.
 * @param args  The tool arguments — a JSON string (`call.function.arguments`)
 *              or an already-parsed object.
 * @param tools Tools to dispatch against; defaults to {@link allTools}.
 * @returns The tool's result.
 */
export async function dispatchToolCall(
  name: string,
  args: string | Record<string, unknown>,
  tools: ScoutTool[] = allTools,
): Promise<unknown> {
  const tool = tools.find((t) => t.name === name);
  if (!tool) {
    throw new Error(`Unknown tool: ${name}`);
  }

  const raw = typeof args === "string" ? JSON.parse(args) : args;
  const parsed = tool.inputSchema.parse(raw);
  return await tool.execute(parsed);
}
