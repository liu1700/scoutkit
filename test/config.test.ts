import { afterEach, describe, expect, it } from "vitest";
import { configure, getConfig, requireConfig, resetConfig } from "../src/config/env";
import { MissingKeyError } from "../src/core/errors";

/**
 * Offline tests for the central credential-resolution module. These never touch
 * the network or real environment variables — they exercise the programmatic
 * `configure()` override path and the `requireConfig()` failure mode.
 */
describe("config/env", () => {
  // Keep tests isolated: every test starts from a clean override map.
  afterEach(() => {
    resetConfig();
  });

  it("configure() sets a value that getConfig() returns", () => {
    configure({ exaApiKey: "x" });
    expect(getConfig().exaApiKey).toBe("x");
  });

  it("configure() merges across calls (later calls win)", () => {
    configure({ exaApiKey: "first" });
    configure({ tavilyApiKey: "second" });
    const cfg = getConfig();
    expect(cfg.exaApiKey).toBe("first");
    expect(cfg.tavilyApiKey).toBe("second");

    configure({ exaApiKey: "override" });
    expect(getConfig().exaApiKey).toBe("override");
  });

  it("requireConfig() returns the configured value", () => {
    configure({ exaApiKey: "abc123" });
    expect(requireConfig("exaApiKey")).toBe("abc123");
  });

  it("configure() supports Xquik keys for TweetClaw-compatible tools", () => {
    configure({ xquikApiKey: "xq_test", xquikBaseUrl: "https://xquik.example" });
    const cfg = getConfig();
    expect(cfg.xquikApiKey).toBe("xq_test");
    expect(cfg.xquikBaseUrl).toBe("https://xquik.example");
  });

  it("requireConfig() throws MissingKeyError for an unset key", () => {
    // Make this hermetic: ensure neither configure() nor the environment can
    // supply the key, so the missing-credential path is what we actually test.
    const saved = process.env.SERPER_API_KEY;
    delete process.env.SERPER_API_KEY;
    try {
      expect(() => requireConfig("serperApiKey")).toThrow(MissingKeyError);
    } finally {
      if (saved !== undefined) process.env.SERPER_API_KEY = saved;
    }
  });

  it("resetConfig() clears programmatic overrides", () => {
    // Hermetic: remove any ambient EXA_API_KEY so that, once the override is
    // cleared, the resolved value is genuinely undefined rather than env-backed.
    const saved = process.env.EXA_API_KEY;
    delete process.env.EXA_API_KEY;
    try {
      configure({ exaApiKey: "temp" });
      expect(getConfig().exaApiKey).toBe("temp");

      resetConfig();
      expect(getConfig().exaApiKey).toBeUndefined();
    } finally {
      if (saved !== undefined) process.env.EXA_API_KEY = saved;
    }
  });
});
