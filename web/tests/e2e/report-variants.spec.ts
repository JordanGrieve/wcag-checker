// Reports changed by hand (no screenshot, a long address, nothing failed, an old format), shown
// the only way a report other than the examples reaches the site: as a hosted scan's permalink,
// /r/?id=<id>. The page asks the mock API for the audit, and the test answers with the changed
// report instead. Runs in the scan-flow project (playwright.config.ts), on out-scan/.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { findingAnchor } from "../../src/lib/finding-key";
import { entriesFor } from "../../src/lib/findings";
import type { Report } from "../../src/lib/report";
import { fixtureBytes, fixtureJson } from "../fixtures";
import { bannedWordsIn } from "../wording";

const API = "http://127.0.0.1:3199";
const presets = JSON.parse(readFileSync(new URL("../../scripts/mock-api-presets.json", import.meta.url), "utf-8")) as {
  done: Record<"audit", string>;
};

const audit = fixtureJson("audit");
const nav = (page: Page) => page.getByRole("navigation", { name: "In this report" });
const band = (page: Page) => page.getByTestId("report-band");

let nextId = 900;

/**
 * Shows `report` at a permalink of its own: a finished audit as the mock API sends one (its
 * headers and fields, from a preset), with this report in it, and the audit fixture's
 * screenshots or none.
 */
async function showReport(page: Page, report: unknown, withScreenshot: boolean) {
  const id = `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`;
  await page.route(`${API}/v1/audits/${id}`, async (route) => {
    const real = await route.fetch({ url: `${API}/v1/audits/${presets.done.audit}` });
    const body = (await real.json()) as Record<string, unknown>;
    await route.fulfill({
      response: real,
      json: {
        ...body,
        id,
        report,
        screenshot: withScreenshot ? `/v1/audits/${id}/screenshot` : null,
        reflowScreenshot: withScreenshot ? `/v1/audits/${id}/screenshot-320` : null,
      },
    });
  });
  for (const [path, file] of [
    ["screenshot", "audit.jpg"],
    ["screenshot-320", "audit-320.jpg"],
  ]) {
    await page.route(`${API}/v1/audits/${id}/${path}`, (route) =>
      route.fulfill({ body: Buffer.from(fixtureBytes(file!)), contentType: "image/jpeg" }),
    );
  }
  await page.goto(`/r/?id=${id}`);
  await expect(page.locator("#report-heading")).toBeVisible();
}

// app/error.tsx: a report that gets through the checks (lib/report.ts) but holds something no page can draw.
test("a report that can't be drawn says so, inside the site, and Try again draws it afresh", async ({ page }) => {
  const id = "00000000-0000-4000-8000-000000000899";
  const [first, ...rest] = audit.failed;
  const broken = { ...audit, failed: [{ ...first, about: null }, ...rest] };
  let answers = 0;
  await page.route(`${API}/v1/audits/${id}`, async (route) => {
    const real = await route.fetch({ url: `${API}/v1/audits/${presets.done.audit}` });
    const body = (await real.json()) as Record<string, unknown>;
    answers++;
    await route.fulfill({
      response: real,
      json: { ...body, id, report: answers <= 2 ? broken : audit, screenshot: null, reflowScreenshot: null },
    });
  });
  await page.goto(`/r/?id=${id}`);
  const heading = page.getByRole("heading", { level: 1, name: "This report couldn’t be shown" });
  await expect(heading).toBeFocused();
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Go to the home page" })).toHaveAttribute("href", "/");

  // Broken still: said again, with focus back on the heading rather than lost with the button.
  await page.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => answers).toBe(2);
  await expect(heading).toBeFocused();

  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator("#report-heading")).toHaveText(audit.target.title);
  await expect(heading).toHaveCount(0);
});

test("a rule's page is a link only when it is a web address", async ({ page }) => {
  const axe = fixtureJson("axe");
  const broken = {
    ...axe,
    axe: { ...axe.axe!, failed: axe.axe!.failed.map((f) => ({ ...f, helpUrl: "file:///etc" })) },
  };
  await showReport(page, broken, false);
  const report = page.locator(".report");
  await expect(report.getByText(/^axe-core’s page about /).first()).toBeAttached();
  await expect(report.locator('a[href^="file:"]')).toHaveCount(0);
  await page.evaluate((anchor) => (window.location.hash = anchor), findingAnchor(broken.axe.failed[0]!));
  const detail = page.locator("section.detail");
  await expect(detail.getByText(/^axe-core’s page about /)).toBeVisible();
  await expect(detail.locator('a[href^="file:"]')).toHaveCount(0);
});

test("with nothing failed and nothing for a person to look at, where the problems are says so and no more", async ({
  page,
}) => {
  const none = <T extends { failed: unknown[]; needsHuman: unknown[] } | null>(part: T) =>
    part === null ? part : { ...part, failed: [], needsHuman: [] };
  const clean = {
    ...audit,
    failed: [],
    needsHuman: [],
    fixGroups: [],
    axe: none(audit.axe),
    interaction: none(audit.interaction),
    reflow: none(audit.reflow),
    structure: audit.structure === null ? null : { ...audit.structure, needsHuman: [] },
    images: audit.images === null ? null : { ...audit.images, needsHuman: [] },
  };
  await showReport(page, clean, false);
  const problems = page.getByTestId("problems");
  await expect(problems).toHaveText("Where the problems areNo problems found in what was measured.");
  expect(bannedWordsIn(await problems.innerText(), true)).toEqual([]);

  // An empty list says so and no more: no lead, and no count line.
  await nav(page).getByRole("link", { name: "Needs a human" }).click();
  await expect(page.getByText("Nothing on this page needs a human decision.")).toBeVisible();
  // (The report's live region, outside the list, still says it to a screen reader.)
  await expect(page.locator("#findings").getByText("Needs a human: showing all 0.", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/The scan found these/)).toHaveCount(0);
  await nav(page).getByRole("link", { name: "Failed" }).click();
  await expect(page.getByText("Nothing on this page is in the failed list.")).toBeVisible();
});

test("says why a finding has no crop, in words that fit a hosted scan", async ({ page }) => {
  const finding = `#${entriesFor(audit)[0]!.anchor}`;
  for (const [report, words] of [
    [audit, "No crop: the scanner kept no screenshot of this page."],
    [{ ...audit, evidence: null }, "No crop: this scan took no screenshot."],
  ] as const) {
    await showReport(page, report, false);
    await page.goto(page.url() + finding);
    await expect(page.locator(".detail-where .crop-note")).toHaveText(words);
  }
});

test("says how many files the page was measured without, when the scanner stopped any", async ({ page }) => {
  const conditions = page.locator(".conditions");
  await showReport(page, audit, true);
  await expect(conditions.locator("dt", { hasText: "Not loaded" })).toHaveCount(0);

  const inside = await conditions.locator("dt", { hasText: "Not looked inside" }).locator("+ dd").innerText();
  const limitations = [...audit.limitations, { kind: "stopped-request", count: 3 }];
  await showReport(page, { ...audit, limitations }, true);
  await expect(conditions.locator("dt", { hasText: "Not loaded" }).locator("+ dd")).toHaveText(
    "The page asked for 3 files or connections the scanner doesn't allow: too big, too many, or somewhere a scan " +
      "never goes. The page was measured without them, so it may look different to you.",
  );
  await expect(conditions.locator("dt", { hasText: "Not looked inside" }).locator("+ dd")).toHaveText(inside);
});

test.describe("header band", () => {
  test("leaves the screenshot's frame out when there is no screenshot, and the text takes the width", async ({
    page,
  }) => {
    await showReport(page, audit, false);
    await expect(page.locator("#report-heading")).toHaveText(audit.target.title);
    await expect(band(page).locator(".band-shot")).toHaveCount(0);
    await expect(band(page)).not.toHaveClass(/has-shot/);
    await expect(band(page).locator(".band-source")).toHaveText("Report · scanned by WCAG Checker's hosted scanner");
    const notice = await band(page).locator(".report-notice").boundingBox();
    expect(notice!.width).toBeGreaterThan(1000);
  });

  test("offers to open the address only when it is a web address, and wraps a long one so all of it shows", async ({
    page,
  }) => {
    const long = `https://shop.example.com/collections/${"silk-sleepwear-".repeat(12)}?page=2`;
    await showReport(page, { ...audit, target: { ...audit.target, finalUrl: long, requestedUrl: long } }, true);
    const open = band(page).getByRole("link", { name: "Open the scanned page" });
    await expect(open).toHaveAttribute("href", long);
    const box = await open.boundingBox();
    // Rounded: Firefox gives 44px as 43.99998.
    expect(Math.round(box!.height)).toBeGreaterThanOrEqual(44);
    expect(Math.round(box!.width)).toBeGreaterThanOrEqual(44);
    const address = band(page).locator(".address-text");
    await expect(address).toHaveText(long);
    // Wrapped, never cut: a tooltip (title) can't be opened from a keyboard or a touch screen, so
    // cut text would be lost at 400% zoom (1.4.10) and with more text spacing (1.4.12).
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 800 });
      expect(
        await address.evaluate((el) => [
          getComputedStyle(el).textOverflow,
          el.scrollWidth > el.clientWidth,
          document.documentElement.scrollWidth > document.documentElement.clientWidth,
        ]),
      ).toEqual(["clip", false, false]);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    // Written out whole in "How the page was scanned".
    await expect(page.locator(".conditions")).toContainText(long);

    // Never for an address that isn't http or https.
    const script = "javascript:alert(1)";
    await showReport(page, { ...audit, target: { ...audit.target, finalUrl: script, requestedUrl: script } }, true);
    await expect(band(page).locator(".address-text")).toHaveText(script);
    await expect(band(page).getByRole("link", { name: /^Open/ })).toHaveCount(0);
  });
});

test("with nothing failed, says so plainly and draws no result: a 0, no tick", async ({ page }) => {
  const zeroFailures: Report = {
    ...audit,
    target: { ...audit.target, title: "Nothing failed" },
    failed: [],
    fixGroups: [],
  };
  await showReport(page, zeroFailures, true);
  await expect(page.locator("#report-heading")).toHaveText("Nothing failed");
  await expect(page.locator("#overview-heading")).toHaveText(/^Nothing that was measured failed/);
  // A plain 0, with no square for it, and no fixes: nothing drawn that reads as a pass.
  const failed = page.getByRole("list", { name: "Counts" }).getByRole("listitem").first();
  await expect(failed.locator(".count-value")).toHaveText("0");
  await expect(failed.locator(".count-square")).toHaveCount(0);
  await expect(page.getByTestId("top-fixes")).toContainText("Nothing failed, so there are no fixes.");
  await expect(page.getByTestId("top-fixes").getByRole("listitem")).toHaveCount(0);
  expect(bannedWordsIn(await page.locator(".report").innerText(), true)).toEqual([]);
  await nav(page)
    .getByRole("link", { name: /^What to fix first/ })
    .click();
  await expect(page.locator("#fix-first")).toContainText("Nothing failed, so there is nothing to fix first.");
});

test("with more findings than squares can show, draws bars against the largest count", async ({ page }) => {
  const one = audit.failed[0]!;
  const many: Report = {
    ...audit,
    failed: Array.from({ length: 40 }, (_, i) => ({ ...one, selector: `${one.selector}:nth-child(${i + 1})` })),
    fixGroups: [],
  };
  await showReport(page, many, true);
  const rows = page.getByRole("list", { name: "Counts" }).getByRole("listitem");
  await expect(rows.first().locator(".count-value")).toHaveText("40");
  await expect(page.locator(".count-square")).toHaveCount(0);
  const widths = await rows
    .locator(".bar-fill")
    .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().width / el.parentElement!.clientWidth));
  // 40 failed fill the bar; the 4 for a person are a tenth of it.
  expect(widths[0]).toBeCloseTo(1, 1);
  expect(widths[1]).toBeCloseTo(0.1, 1);
});

test("says so when a report is from before the keyboard walk", async ({ page }) => {
  const report = fixtureJson("interaction");
  const { interaction, ...rest } = report;
  expect(interaction).not.toBeNull();
  const old = {
    ...rest,
    schemaVersion: 1,
    fixGroups: report.fixGroups
      .filter((g) => g.kind !== "interaction-rule")
      .map(({ rule, ...g }) => ({ ...g, axeRule: rule })),
  };
  await showReport(page, old, true);
  await expect(page.locator("#report-heading")).toHaveText(report.target.title);
  await nav(page).getByRole("link", { name: "Keyboard" }).click();
  await expect(page.getByTestId("keyboard-walk")).toContainText(
    "from before WCAG Checker walked pages with the keyboard",
  );
  await expect(page.getByRole("list", { name: "Tab order" })).toHaveCount(0);
});
