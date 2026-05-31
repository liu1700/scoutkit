import { allTools } from "../tools";
import type { ScoutTool } from "../tools/types";

/**
 * Convert scoutkit tools into a tool set for the Vercel AI SDK.
 *
 * The result is a plain object keyed by tool name, ready to be spread straight
 * into a generation call:
 *
 * ```ts
 * import { generateText } from "ai";
 * import { toVercelTools } from "scoutkit/adapters/vercel-ai";
 *
 * const { text } = await generateText({
 *   model,
 *   tools: toVercelTools(),
 *   prompt: "...",
 * });
 * ```
 *
 * Each entry intentionally carries BOTH `parameters` and `inputSchema` set to
 * the same Zod schema. The Vercel AI SDK changed the field name across major
 * versions: v3/v4 read the tool's schema from `parameters`, while v5 reads it
 * from `inputSchema`. Emitting both keys keeps a single tool object compatible
 * with every supported SDK version without taking a dependency on `ai` itself
 * (which would otherwise pin us to one major version). Because we never import
 * `ai`, this adapter stays dependency-free and version-agnostic.
 */
export function toVercelTools(tools: ScoutTool[] = allTools): Record<string, any> {
  const map: Record<string, any> = {};
  for (const tool of tools) {
    map[tool.name] = {
      description: tool.description,
      // v3/v4 of the Vercel AI SDK read the schema from `parameters`...
      parameters: tool.inputSchema,
      // ...and v5 reads it from `inputSchema`. Provide both for compatibility.
      inputSchema: tool.inputSchema,
      execute: async (args: any) => tool.execute(args),
    };
  }
  return map;
}
