// Loading Cloudflare's script (lib/turnstile.ts): one request however many widgets ask, and one
// that failed, either way it can, is tried again rather than remembered until the page is
// reloaded. The page is a stand-in: a script's tag that the test loads or fails by hand.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Turnstile } from "@/lib/turnstile";

interface Tag {
  src: string;
  onload: () => void;
  onerror: () => void;
  remove: () => void;
}

const TURNSTILE: Turnstile = { render: () => "w1", reset: () => {}, remove: () => {} };

describe("loadTurnstile", () => {
  let tags: Tag[];
  let inPage: Tag[];
  let browser: { turnstile?: Turnstile };
  let load: () => Promise<Turnstile>;

  beforeEach(async () => {
    tags = [];
    inPage = [];
    browser = {};
    vi.stubGlobal("window", browser);
    vi.stubGlobal("document", {
      createElement: () => {
        const tag = { src: "", remove: () => (inPage = inPage.filter((t) => t !== tag)) } as unknown as Tag;
        tags.push(tag);
        return tag;
      },
      head: { appendChild: (tag: Tag) => inPage.push(tag) },
    });
    // A fresh copy each time: the script being loaded is kept in the module.
    vi.resetModules();
    const { loadTurnstile } = await import("@/lib/turnstile");
    load = () => loadTurnstile("https://check.test/api.js");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks for the script once, however many widgets want it", async () => {
    const first = load();
    const second = load();
    expect(tags.map((tag) => tag.src)).toEqual(["https://check.test/api.js"]);
    browser.turnstile = TURNSTILE;
    tags[0]?.onload();
    await expect(first).resolves.toBe(TURNSTILE);
    await expect(second).resolves.toBe(TURNSTILE);
    await expect(load()).resolves.toBe(TURNSTILE);
    expect(tags).toHaveLength(1);
  });

  it.each([
    ["didn't load", "onerror"],
    ["loaded but didn't start", "onload"],
  ] as const)("asks again after a script that %s", async (_, ends) => {
    const first = load();
    tags[0]?.[ends]();
    await expect(first).rejects.toThrow("Turnstile");
    expect(inPage).toEqual([]);

    const second = load();
    expect(tags).toHaveLength(2);
    browser.turnstile = TURNSTILE;
    tags[1]?.onload();
    await expect(second).resolves.toBe(TURNSTILE);
  });
});
