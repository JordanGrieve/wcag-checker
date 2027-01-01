// The counts on the Keyboard, Narrow screen and Page structure tabs ("3 failures, 2 items for a
// person") open the Failed or Needs a human list filtered to that check, and the overview has a
// link to What to fix first. They change only the query, so they work like the report's own tabs:
// the view shows in place, with no page load (which would refetch a hosted report and drop focus
// to the top of the page), and focus moves to its heading, because the link the keyboard was on
// has gone with its view (2.4.3).
import { expect, test } from "@playwright/test";
import { started } from "../started";

const CASES = [
  {
    tab: "keyboard",
    label: "Keyboard",
    counts: "keyboard-counts",
    listName: "Failed",
    list: /^Failed/,
    probe: "keyboard",
  },
  {
    tab: "reflow",
    label: "Narrow screen",
    counts: "reflow-counts",
    listName: "Failed",
    list: /^Failed/,
    probe: "reflow",
  },
  {
    tab: "structure",
    label: "Page structure",
    counts: "structure-counts",
    listName: "Needs a human",
    list: /^Needs a human/,
    probe: "structure",
  },
] as const;

// The report's status message says which view shows, for a screen reader. Opened from its tab, a
// view's message is "Showing Keyboard."; the count must replace it with the list it opened, or the
// message names a view that has gone (CodeRabbit on #84).
for (const c of CASES) {
  test(`the ${c.tab} tab's count says in the status message which list it opened`, async ({ page }) => {
    await page.goto("/example/keyboard/");
    await page
      .getByRole("navigation", { name: "In this report" })
      .getByRole("link", { name: new RegExp(`^${c.label}`) })
      .click();
    await expect(page.getByRole("status").filter({ hasText: `Showing ${c.label}.` })).toHaveCount(1);

    await page.getByTestId(c.counts).getByRole("link").first().click();

    await expect(page.locator("#findings-heading")).toBeFocused();
    await expect(page.getByRole("status").filter({ hasText: `Showing ${c.label}.` })).toHaveCount(0);
    await expect(page.getByRole("status").filter({ hasText: `${c.listName}: showing` })).toHaveCount(1);
  });
}

for (const c of CASES) {
  test(`the ${c.tab} tab's first count opens its list in place, with focus on the list's heading`, async ({ page }) => {
    await page.goto(`/example/keyboard/?tab=${c.tab}`);
    // Set on this page's window: a page load would start a new window without it.
    await page.evaluate(() => Object.assign(window, { stayedOnThisPage: true }));

    const link = page.getByTestId(c.counts).getByRole("link").first();
    await link.focus();
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(new RegExp(`probe=${c.probe}`));
    await expect(
      page.getByRole("navigation", { name: "In this report" }).getByRole("link", { name: c.list }),
    ).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#findings-heading")).toBeFocused();
    expect(await page.evaluate(() => "stayedOnThisPage" in window)).toBe(true);
  });
}

// The tab and this link have the same words, so they go to the same address (2.4.9): with no count
// in the tab's name, a list of the page's links has nothing else to tell them apart (January 2027).
test("the overview's What to fix first opens that view in place, at its tab's own address", async ({ page }) => {
  await page.goto("/example/audit/");
  // Before that, the browser follows the link itself, and loads the page again.
  await started(page);
  await page.evaluate(() => Object.assign(window, { stayedOnThisPage: true }));
  const words = { name: "What to fix first", exact: true };
  const tab = page.getByRole("navigation", { name: "In this report" }).getByRole("link", words);
  const link = page.getByTestId("top-fixes").getByRole("link", words);
  await expect(link).toHaveAttribute("href", (await tab.getAttribute("href"))!);

  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\?tab=fix-first$/);
  await expect(tab).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#fix-first-heading")).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: "Showing What to fix first." })).toHaveCount(1);
  expect(await page.evaluate(() => "stayedOnThisPage" in window)).toBe(true);
});

test("a count opened in a new tab (Ctrl+click) still goes to the list's address", async ({ page, context }) => {
  await page.goto("/example/keyboard/?tab=keyboard");
  const link = page.getByTestId("keyboard-counts").getByRole("link").first();
  const opened = context.waitForEvent("page");
  await link.click({ modifiers: ["ControlOrMeta"] });
  const other = await opened;
  await other.waitForLoadState();
  expect(other.url()).toMatch(/probe=keyboard/);
  // The first tab stayed where it was.
  await expect(page).toHaveURL(/\?tab=keyboard$/);
});
