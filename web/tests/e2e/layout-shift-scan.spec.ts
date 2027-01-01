// No layout shift (CLS 0) on the hosted scan's pages, on the build with the scanner switched on
// against the mock API (playwright.config.ts, project scan-flow): the landing page with the scan
// box, a scan in progress, a scan that finishes into its report, a permalink, a failed scan, and a
// check of several pages running and finished. On a desktop, a tablet and a phone, at full speed and
// on slow 4G. That Cloudflare's box can't move a page being read: scan-flow.spec.ts.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { DEVICES, runs, shiftsOn } from "../layout-shift";

const presets = JSON.parse(readFileSync(new URL("../../scripts/mock-api-presets.json", import.meta.url), "utf-8")) as {
  done: Record<"fix-groups" | "audit", string>;
  running: string;
  failed: Record<"load-failed", string>;
  checks: Record<"done" | "running", { id: string }>;
};

/** Waits for a check's overview: it is drawn once every page's report has come from the API. */
const checkOverview = async (page: Page) => {
  await expect(page.locator("#check-heading")).toBeVisible({ timeout: 60_000 });
};

/** Waits for the report's heading: a scan's report comes from the API after the page loads. */
const report = async (page: Page) => {
  await expect(page.locator("#report-heading")).toBeVisible({ timeout: 60_000 });
};

// A scan and a check started for the test: every poll moves a mock audit on a step, so they go
// through each stage on the way to the report or the overview.
const SCAN_TO_REPORT = "/scan/?id=(a new scan)";
const CHECK_TO_OVERVIEW = "/check/?id=(a new check)";

/** The path with a scan or check of its own in it, if it needs one. */
async function addressOf(path: string): Promise<string> {
  const pages = path === CHECK_TO_OVERVIEW ? 5 : 1;
  if (pages === 1 && path !== SCAN_TO_REPORT) return path;
  const digits = `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
  const response = await fetch("http://127.0.0.1:3199/v1/audits", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: `https://example.com/${randomUUID()}`, turnstileToken: `mock-token-${digits}`, pages }),
  });
  expect(response.status).toBe(202);
  const started = (await response.json()) as { id: string; check: string | null };
  return pages === 1 ? `/scan/?id=${started.id}` : `/check/?id=${started.check}`;
}

/** Each page, and what to wait for before measuring (a report comes from the API after the page loads). */
const PAGES = new Map<string, ((page: Page) => Promise<void>) | undefined>([
  ["/", undefined],
  [`/scan/?id=${presets.running}`, undefined],
  [SCAN_TO_REPORT, report],
  [`/r/?id=${presets.done.audit}`, report],
  [`/r/?id=${presets.done.audit}&tab=failed`, report],
  [`/r/?id=${presets.failed["load-failed"]}`, undefined],
  [`/check/?id=${presets.checks.running.id}`, undefined],
  [`/check/?id=${presets.checks.done.id}`, checkOverview],
  [CHECK_TO_OVERVIEW, checkOverview],
]);

// Slow on the tablet and desktop too: a scan going from progress to its report.
for (const { path, device, slow } of runs([...PAGES.keys()], [SCAN_TO_REPORT])) {
  test(`${path} on a ${device}${slow ? ", slow 4G" : ""}: nothing shifts`, async ({ browser, baseURL }) => {
    test.setTimeout(180_000);
    const shifts = await shiftsOn(browser, baseURL!, await addressOf(path), DEVICES[device]!, slow, PAGES.get(path));
    expect(shifts).toEqual([]);
  });
}
