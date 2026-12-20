import { afterEach, expect, it, vi } from "vitest";
import { configure, resetConfig } from "../src/config/env";
import { getListTweets, getUserInfo, getUserLastTweets, searchTweets } from "../src/clients/twitter";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  resetConfig();
});

it("keeps the legacy alias on the old host and never retries 410", async () => {
  vi.stubEnv("TWITTERAPI_KEY", "");
  vi.stubEnv("TWITTER_API_KEY", "legacy");
  vi.stubEnv("SCOUTKIT_BLIPBIRD_API_KEY", "");
  const fetch = vi.fn().mockResolvedValue(new Response("gone", { status: 410 }));
  vi.stubGlobal("fetch", fetch);
  await expect(searchTweets({ query: "news" })).rejects.toMatchObject({ status: 410 });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(new URL(fetch.mock.calls[0][0]).host).toBe("api.twitterapi.io");
  expect(fetch.mock.calls[0][1].headers["X-API-Key"]).toBe("legacy");
});

it("uses the scoped key for search, preserving the query and local filter", async () => {
  vi.stubEnv("SCOUTKIT_BLIPBIRD_API_KEY", "new");
  configure({ twitterApiKey: "legacy" });
  const fetch = vi.fn().mockResolvedValue(Response.json({
    tweets: [{ id: "1", likeCount: 3 }, { id: "2", likeCount: 1 }],
  }));
  vi.stubGlobal("fetch", fetch);
  const rows = await searchTweets({ query: "cat & dog", queryType: "Top", minLikes: 2 });
  expect(rows.map(row => row.id)).toEqual(["1"]);
  const [url, init] = fetch.mock.calls[0];
  expect(new URL(url).searchParams.get("query")).toBe("cat & dog");
  expect(new URL(url).origin).toBe("https://api.blipbird.com");
  expect(init.headers["X-API-Key"]).toBe("new");
  expect(init.redirect).toBe("error");
});

it.each(["list", "user"])("pins the key and stops on a repeated %s cursor", async kind => {
  configure({ blipbirdApiKey: "new" });
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    configure({ blipbirdApiKey: "changed" });
    expect(init.headers).toEqual({ "X-API-Key": "new" });
    const cursor = new URL(url).searchParams.get("cursor");
    return Response.json({
      data: { tweets: [{ id: cursor || "first" }] }, has_next_page: true, next_cursor: "second",
    });
  });
  vi.stubGlobal("fetch", fetch);
  const rows = kind === "list" ? await getListTweets({ listId: "9" }) : await getUserLastTweets({ userName: "cat" });
  expect(rows.map(row => row.id)).toEqual(["first", "second"]);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("does not turn an error envelope into a successful empty profile", async () => {
  configure({ blipbirdApiKey: "new" });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ status: "error", message: "missing" })));
  await expect(getUserInfo({ userName: "missing" })).rejects.toMatchObject({ provider: "blipbird", body: "missing" });
});
