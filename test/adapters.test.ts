import { describe, expect, it } from "vitest";
import { allTools } from "../src/tools";
import { toAnthropicTools, toOpenAITools, toVercelTools } from "../src/index";

/**
 * Offline shape tests for the framework adapters. These assert that each
 * adapter emits the structure the target framework expects, and that the
 * count matches the registry. `execute` is intentionally never invoked — doing
 * so would hit a live upstream API.
 */
describe("adapters", () => {
  describe("toOpenAITools()", () => {
    const tools = toOpenAITools();

    it("emits one entry per registered tool", () => {
      expect(tools).toHaveLength(allTools.length);
    });

    it("every entry is an object-typed function tool", () => {
      for (const tool of tools as any[]) {
        expect(tool.type).toBe("function");
        expect(typeof tool.function.name).toBe("string");
        expect(tool.function.parameters.type).toBe("object");
      }
    });
  });

  describe("toAnthropicTools()", () => {
    const tools = toAnthropicTools();

    it("emits one entry per registered tool", () => {
      expect(tools).toHaveLength(allTools.length);
    });

    it("every entry has an object-typed input_schema", () => {
      for (const tool of tools as any[]) {
        expect(typeof tool.name).toBe("string");
        expect(tool.input_schema.type).toBe("object");
      }
    });
  });

  describe("toVercelTools()", () => {
    const tools = toVercelTools();

    it("emits one entry per registered tool", () => {
      expect(Object.keys(tools)).toHaveLength(allTools.length);
    });

    it("every value has an execute function plus both schema keys", () => {
      for (const value of Object.values(tools) as any[]) {
        expect(typeof value.execute).toBe("function");
        // Carries BOTH keys for cross-version Vercel AI SDK compatibility.
        expect(value).toHaveProperty("parameters");
        expect(value).toHaveProperty("inputSchema");
      }
    });
  });
});
