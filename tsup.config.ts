import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    "bin/scoutkit-mcp": "bin/scoutkit-mcp.ts",
  },
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  sourcemap: true,
  target: "node18",
  splitting: false,
  // The MCP/AI SDKs are optional peers — never bundle them.
  external: ["@modelcontextprotocol/sdk", "ai"],
});
