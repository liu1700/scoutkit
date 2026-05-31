import type { z } from "zod";

/**
 * A framework-agnostic agent tool: a name, an LLM-facing description, a Zod
 * input schema, and an async `execute`. Adapters (Vercel AI SDK, OpenAI,
 * Anthropic, MCP) turn this one shape into whatever a given framework expects.
 *
 * This is the ERASED registry type — `inputSchema` is a generic `ZodTypeAny`
 * and `execute` takes `any`, so a heterogeneous `ScoutTool[]` (the `allTools`
 * registry) type-checks cleanly. Define tools with {@link defineTool}, which
 * keeps each call site's input fully typed.
 *
 * `inputSchema` MUST be a `z.object({...})` at runtime — adapters rely on its
 * `.shape` (MCP) and on JSON-Schema conversion (OpenAI/Anthropic) producing an
 * `object`-typed schema.
 */
export interface ScoutTool {
  /** Unique, snake_case, model-facing name, e.g. "twitter_search". */
  name: string;
  /** One- or two-sentence description telling the model when to use this tool. */
  description: string;
  /** Zod object schema for the tool's arguments. */
  inputSchema: z.ZodTypeAny;
  /** Runs the underlying client with validated/parsed arguments. */
  execute: (input: any) => Promise<any>;
  /** Optional grouping tags, e.g. ["social", "search"]. */
  tags?: string[];
}

/** The typed shape passed to {@link defineTool}, before generic erasure. */
export interface ScoutToolInit<S extends z.ZodTypeAny, O> {
  name: string;
  description: string;
  inputSchema: S;
  /**
   * Runs the underlying client. Receives the schema's PARSED output (`z.infer`),
   * i.e. with `.default()`s applied — adapters validate/parse the model's raw
   * arguments through `inputSchema` before calling `execute`.
   */
  execute: (input: z.infer<S>) => Promise<O>;
  tags?: string[];
}

/**
 * Define a tool with full type inference: `S` is inferred from `inputSchema`
 * so `execute`'s `input` is the schema's parsed output type (defaults applied).
 * The returned value is the erased {@link ScoutTool}, so tools drop cleanly
 * into a `ScoutTool[]` registry regardless of their individual schemas.
 */
export function defineTool<S extends z.ZodTypeAny, O>(
  tool: ScoutToolInit<S, O>,
): ScoutTool {
  return tool as unknown as ScoutTool;
}
