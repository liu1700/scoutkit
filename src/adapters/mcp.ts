/**
 * Model Context Protocol (MCP) adapter for scoutkit.
 *
 * Exposes the scoutkit tool registry as an MCP server so any MCP-compatible
 * host (Claude Desktop, Cursor, etc.) can call them over stdio.
 *
 * The MCP SDK (`@modelcontextprotocol/sdk`) is an OPTIONAL peer dependency, so
 * it is loaded via DYNAMIC `import()` *inside* the functions below. This keeps
 * the `scoutkit` package importable (e.g. for the OpenAI/Anthropic adapters)
 * even when the SDK is not installed; the SDK is only required if you actually
 * build or start an MCP server.
 *
 * --- API used (@modelcontextprotocol/sdk@1.29.0) -------------------------
 *   import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
 *   import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
 *
 *   const server = new McpServer({ name, version });
 *   server.registerTool(
 *     name,
 *     { description, inputSchema: <ZodRawShape> },
 *     async (args) => ({ content: [{ type: "text", text }] }),
 *   );
 *   await server.connect(new StdioServerTransport());
 * ------------------------------------------------------------------------
 */

import type { z } from "zod";
import type { ScoutTool } from "../tools/types";
import { allTools } from "../tools";

/**
 * Minimal structural type for the MCP `McpServer` instance we return. The real
 * type lives in the optional `@modelcontextprotocol/sdk` peer dependency, which
 * may not be installed, so we describe only the surface we rely on. Callers who
 * have the SDK installed can cast this to the concrete `McpServer` type.
 */
export interface ScoutMcpServer {
  /** Register a tool with a config object and async handler. */
  registerTool(
    name: string,
    config: { description?: string; inputSchema?: Record<string, unknown> },
    cb: (args: Record<string, unknown>) => Promise<McpToolResult>,
  ): unknown;
  /** Attach the server to a transport and start listening. */
  connect(transport: unknown): Promise<void>;
  /** Close the server connection. */
  close(): Promise<void>;
  /** Allow access to any additional SDK members (e.g. `server`). */
  [key: string]: unknown;
}

/** The result shape an MCP tool handler returns. */
export interface McpToolResult {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
}

/** Options for {@link createMcpServer} and {@link startStdioMcpServer}. */
export interface CreateMcpServerOptions {
  /** Tools to expose. Defaults to the full {@link allTools} registry. */
  tools?: ScoutTool[];
  /** MCP server name advertised to the host. Defaults to `"scoutkit"`. */
  name?: string;
  /** MCP server version advertised to the host. Defaults to `"0.1.0"`. */
  version?: string;
}

/**
 * Build an MCP server exposing the given scoutkit tools.
 *
 * Each {@link ScoutTool} is registered with the Zod object SHAPE as its input
 * schema. The handler validates/parses input (via the SDK), runs
 * `tool.execute(args)`, and returns the JSON result as a single text content
 * block. Handler errors are caught and returned as `isError: true` results
 * (so a failing tool doesn't crash the transport).
 *
 * Requires the optional `@modelcontextprotocol/sdk` peer dependency.
 *
 * @returns The configured `McpServer` instance (not yet connected).
 */
export async function createMcpServer(
  opts: CreateMcpServerOptions = {},
): Promise<ScoutMcpServer> {
  const { tools = allTools, name = "scoutkit", version = "0.1.0" } = opts;

  const { McpServer } = await import("@modelcontextprotocol/sdk/server/mcp.js");

  const server = new McpServer({ name, version }) as unknown as ScoutMcpServer;

  for (const tool of tools) {
    // ScoutTool guarantees `inputSchema` is a `z.object({...})`, so `.shape`
    // is the raw shape the MCP SDK expects as its input schema.
    const shape = (tool.inputSchema as unknown as z.ZodObject<z.ZodRawShape>).shape;

    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: shape as unknown as Record<string, unknown>,
      },
      async (args: Record<string, unknown>): Promise<McpToolResult> => {
        try {
          const result = await tool.execute(args);
          return {
            content: [{ type: "text", text: JSON.stringify(result) }],
          };
        } catch (err) {
          return {
            content: [{ type: "text", text: String(err) }],
            isError: true,
          };
        }
      },
    );
  }

  return server;
}

/**
 * Create an MCP server (via {@link createMcpServer}) and connect it to a
 * `StdioServerTransport`, serving the tools over stdin/stdout. This is the
 * entry point for running scoutkit as an MCP server from a CLI.
 *
 * Requires the optional `@modelcontextprotocol/sdk` peer dependency. Resolves
 * once the transport is connected; the process stays alive serving requests.
 */
export async function startStdioMcpServer(
  opts: CreateMcpServerOptions = {},
): Promise<void> {
  const server = await createMcpServer(opts);

  const { StdioServerTransport } = await import(
    "@modelcontextprotocol/sdk/server/stdio.js"
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
}
