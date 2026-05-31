/**
 * Anthropic Messages API adapter.
 *
 * Converts scoutkit's framework-agnostic {@link ScoutTool}s into the shape the
 * Anthropic Messages API expects for its `tools[]` parameter, and dispatches
 * incoming `tool_use` blocks back to the matching tool.
 *
 * Typical usage:
 *
 * ```ts
 * import Anthropic from "@anthropic-ai/sdk";
 * import { toAnthropicTools, dispatchToolUse } from "scoutkit/adapters/anthropic";
 *
 * const client = new Anthropic();
 * const message = await client.messages.create({
 *   model: "claude-sonnet-4-5",
 *   max_tokens: 1024,
 *   tools: toAnthropicTools(),
 *   messages: [{ role: "user", content: "Find recent posts about X" }],
 * });
 *
 * for (const block of message.content) {
 *   if (block.type === "tool_use") {
 *     const result = await dispatchToolUse(block.name, block.input);
 *     // feed `result` back as a tool_result content block...
 *   }
 * }
 * ```
 */

import { zodToJsonSchema } from "zod-to-json-schema";
import { allTools } from "../tools";
import type { ScoutTool } from "../tools/types";

/**
 * A tool definition as accepted by the Anthropic Messages API `tools[]` param.
 * @see https://docs.anthropic.com/en/docs/build-with-claude/tool-use
 */
export interface AnthropicTool {
  /** Model-facing tool name (matches {@link ScoutTool.name}). */
  name: string;
  /** Human/model-readable description of when to use the tool. */
  description: string;
  /** JSON Schema (draft 7) describing the tool's input object. */
  input_schema: Record<string, unknown>;
}

/**
 * Convert scoutkit tools into Anthropic Messages API tool definitions.
 *
 * Plug the result straight into the `tools` parameter of
 * `client.messages.create(...)`.
 *
 * @param tools Tools to expose; defaults to the full {@link allTools} registry.
 */
export function toAnthropicTools(tools: ScoutTool[] = allTools): AnthropicTool[] {
  return tools.map((tool) => {
    const schema = zodToJsonSchema(tool.inputSchema, {
      $refStrategy: "none",
      target: "jsonSchema7",
    });
    delete (schema as { $schema?: unknown }).$schema;

    return {
      name: tool.name,
      description: tool.description,
      input_schema: schema as Record<string, unknown>,
    };
  });
}

/**
 * Execute a tool in response to an Anthropic `tool_use` content block.
 *
 * On a `tool_use` block, call `dispatchToolUse(block.name, block.input)`. The
 * input is validated against the tool's Zod schema before execution; the
 * returned value should be serialized into a `tool_result` content block.
 *
 * @param name  The `tool_use` block's `name`.
 * @param input The `tool_use` block's `input` object.
 * @param tools Tools to dispatch against; defaults to {@link allTools}.
 * @throws If no tool matches `name`, or if `input` fails schema validation.
 */
export async function dispatchToolUse(
  name: string,
  input: Record<string, unknown>,
  tools: ScoutTool[] = allTools,
): Promise<unknown> {
  const tool = tools.find((t) => t.name === name);
  if (!tool) {
    throw new Error(`Unknown tool: ${name}`);
  }
  const parsed = tool.inputSchema.parse(input);
  return await tool.execute(parsed);
}
