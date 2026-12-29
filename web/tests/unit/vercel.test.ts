// The security headers Vercel sends with every page of the site (web/vercel.json). The local
// test server doesn't read vercel.json, so this checks the file itself. Also when Vercel builds.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const config = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf-8")) as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
  ignoreCommand?: string;
  redirects?: { source: string; has?: { type: string; value: string }[]; destination: string; permanent: boolean }[];
};

describe("vercel.json's ignored build step", () => {
  // A repository shaped like this one: the site in web/ (Vercel's root directory), other parts
  // beside it. Vercel runs the command in web/ on the commit it would build: exit 0 skips the
  // build, anything else builds.
  const repo = mkdtempSync(join(tmpdir(), "probe-ignore-"));
  // Without git's own variables: inside a git hook (the pre-push check runs these tests) git sets
  // GIT_DIR and others, which would point these commands at the real repository instead.
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (key.startsWith("GIT_")) delete env[key];
  const git = (...args: string[]) => {
    const run = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], {
      cwd: repo,
      env,
    });
    if (run.status !== 0) throw new Error(`git ${args.join(" ")}: ${run.stderr}`);
  };
  const commit = (path: string, text: string) => {
    mkdirSync(join(repo, path, ".."), { recursive: true });
    writeFileSync(join(repo, path), text);
    git("add", "-A");
    git("commit", "-q", "-m", path);
  };
  const builds = (vercelEnv: string) => {
    const run = spawnSync("bash", ["-c", config.ignoreCommand ?? "exit 1"], {
      cwd: join(repo, "web"),
      env: { ...env, VERCEL_ENV: vercelEnv },
    });
    return run.status !== 0;
  };
  git("init", "-q");
  commit("web/page.txt", "one");
  commit("service/App.java", "one");
  afterAll(() => rmSync(repo, { recursive: true, force: true }));

  it("skips a production build when the commit leaves the site unchanged", () => {
    expect(builds("production")).toBe(false);
  });

  it("builds production when the commit changes the site", () => {
    commit("web/page.txt", "two");
    expect(builds("production")).toBe(true);
  });

  it("never builds previews, even of site changes", () => {
    commit("web/page.txt", "three");
    expect(builds("preview")).toBe(false);
  });
});

describe("vercel.json's redirects", () => {
  const OLD_HOST = "probe-viewer.vercel.app";

  /** Where Vercel sends `path`, or null for a page it serves itself. */
  function sentTo(host: string, path: string): string | null {
    for (const rule of config.redirects ?? []) {
      if (rule.has?.some(({ type, value }) => type === "host" && value !== host) === true) continue;
      // What Vercel's own converter (@vercel/routing-utils) makes of the patterns used here. `:path*`
      // is whole segments only, so it never matches an address that ends in a slash.
      const pattern = rule.source.replace(/\/:\w+\*/g, "(?:/([^/]+(?:/[^/]+)*))?").replace(/:\w+\(/g, "(");
      const match = new RegExp(`^${pattern}$`).exec(path);
      if (match !== null) return rule.destination.replace(/:path\*?/, match[1] ?? "");
    }
    return null;
  }

  // Every page's address ends in a slash (next.config.ts, trailingSlash), and Vercel adds a missing
  // one before it looks at these rules: on 28 December 2026 every old /view/ address was a 404.
  it.each(["/", "/privacy/", "/privacy", "/example/audit/"])("sends %s on the old address to the new one", (path) => {
    expect(sentTo(OLD_HOST, path)).toBe(`https://www.wcagchecker.dev${path}`);
  });

  it.each(["/view/", "/view", "/view/abc/", "/view/abc", "/view/a/b/"])(
    "sends %s, from the report viewer that is gone, to the home page",
    (path) => {
      expect(sentTo("www.wcagchecker.dev", path)).toBe("/");
    },
  );

  it.each(["/", "/words/", "/views/", "/preview/", "/example/view/"])("leaves %s alone", (path) => {
    expect(sentTo("www.wcagchecker.dev", path)).toBeNull();
  });

  it("are all for good", () => {
    expect(config.redirects?.map(({ permanent }) => permanent)).toEqual([true, true]);
  });
});

describe("vercel.json", () => {
  const everyPage = config.headers.find((rule) => rule.source === "/(.*)");
  const header = (key: string) => everyPage?.headers.find((h) => h.key === key)?.value;

  it("sends the security headers with every page", () => {
    expect(everyPage).toBeDefined();
    expect(header("X-Content-Type-Options")).toBe("nosniff");
    expect(header("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(header("Permissions-Policy")).toContain("camera=()");
  });

  it("never lets another site show the pages in a frame", () => {
    expect(header("X-Frame-Options")).toBe("DENY");
    expect(header("Content-Security-Policy")).toContain("frame-ancestors 'none'");
  });

  it("doesn't restrict scripts or frames the pages load themselves (Turnstile's included)", () => {
    const csp = header("Content-Security-Policy") ?? "";
    expect(csp).not.toMatch(/\b(default-src|script-src|frame-src|connect-src)\b/);
  });
});
