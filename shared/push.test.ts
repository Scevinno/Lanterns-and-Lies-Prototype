// Who is notified, and what the service worker does with a notification that arrives anyway (20 Dec).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BEAT_SECONDS, FRESH_SECONDS, toNotify } from "./push";

const T = Date.parse("2026-12-20T12:00:00Z"), at = (s: number) => new Date(T + s * 1000).toISOString();

describe("who is notified", () => {
  it("leaves out anyone whose game is on a screen now, on any of their devices", () => {
    expect(toNotify(["a", "b", "c"], [{ user_id: "a", until: at(20) }, { user_id: "b", until: at(-1) }, { user_id: "b", until: at(5) }], T)).toEqual(["c"]);
  });
  it("tells them again once the app has gone quiet: closed, crashed or offline", () => {
    const rows = [{ user_id: "a", until: at(FRESH_SECONDS) }];
    expect(toNotify(["a"], rows, T + (FRESH_SECONDS - 1) * 1000)).toEqual([]); expect(toNotify(["a"], rows, T + FRESH_SECONDS * 1000)).toEqual(["a"]);
  });
  it("tells everyone when the table is missing or empty, once each, and skips test players", () => {
    expect(toNotify(["a", null, "b", "a"], null, T)).toEqual(["a", "b"]); expect(toNotify(["a"], [], T)).toEqual(["a"]);
  });
  it("allows for two missed beats, and the database uses the same time", () => {
    expect(FRESH_SECONDS).toBeGreaterThan(2 * BEAT_SECONDS);
    expect(readFileSync("supabase/migrations/20261220_on_screen.sql", "utf8")).toContain(`interval '${FRESH_SECONDS} seconds'`);
  });
});

describe("a notification that arrives", () => {
  const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1";
  const CHROME = "Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36";
  async function push(userAgent: string, visible: boolean, tag = "phase-1") {
    const on: Record<string, (e: any) => void> = {}; let shown = 0, work: Promise<unknown> = Promise.resolve();
    const self = { navigator: { userAgent }, addEventListener: (n: string, f: any) => (on[n] = f), clients: { matchAll: async () => [{ visibilityState: visible ? "visible" : "hidden" }] }, registration: { scope: "https://x/", showNotification: async () => { shown++; } } };
    new Function("self", "caches", readFileSync("public/sw.js", "utf8"))(self, {});
    on.push({ data: { json: () => ({ title: "Vote", tag }) }, waitUntil: (p: Promise<unknown>) => (work = p) }); await work; return shown;
  }
  it("always shows on an iPhone, which cancels notifications that show nothing", async () => { expect(await push(IPHONE, true)).toBe(1); expect(await push(IPHONE, false)).toBe(1); });
  it("stays quiet elsewhere while the game is visible, but not when it is hidden or a test was asked for", async () => {
    expect(await push(CHROME, true)).toBe(0); expect(await push(CHROME, false)).toBe(1); expect(await push(CHROME, true, "test")).toBe(1);
  });
});
