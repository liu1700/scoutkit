#!/usr/bin/env node
import { startStdioMcpServer } from "../src/adapters/mcp";

startStdioMcpServer().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
