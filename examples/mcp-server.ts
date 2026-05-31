/**
 * MCP server — expose every scoutkit tool over the Model Context Protocol
 * via stdio, so MCP clients (Claude Desktop, Cursor, etc.) can call them.
 *
 * Run it:
 *   1. npm install @modelcontextprotocol/sdk
 *   2. Put whatever scoutkit keys your tools need (SERPER_API_KEY, EXA_API_KEY,
 *      REDDIT_CLIENT_ID, ...) in `.env`.
 *   3. npx tsx examples/mcp-server.ts   (or: bun run examples/mcp-server.ts)
 *
 * Then point an MCP client at this command. For example, in an MCP client config:
 *   { "command": "npx", "args": ["tsx", "examples/mcp-server.ts"] }
 *
 * (scoutkit also ships a ready-made binary: `npx scoutkit-mcp`.)
 *
 * Note: this server speaks JSON-RPC over stdout/stdin — do not console.log to
 * stdout while it runs, or you will corrupt the protocol stream.
 */

import { startStdioMcpServer } from "scoutkit";

// Resolves when the transport closes; rejects on a startup error.
startStdioMcpServer().catch((err) => {
  console.error(err);
  process.exit(1);
});
