// The "Scan a page" links (header, narrow menu, footer, the ways to use it) on the build with the
// hosted scan on: after following one with Enter, the next Tab goes on from the scan box (2.4.3),
// on the home page and from another page. The other links to places: fragment-links.spec.ts.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { expectTabGoesOnFrom } from "../focus";
import { started } from "../started";

const site = (page: Page) => page.getByRole("navigation", { name: "Site" });
const footer = (page: Page) => page.getByRole("navigation", { name: "Footer" });
const scanBox = (page: Page) => page.locator("#scan-url");

/** Follows `link` with the keyboard to the scan box on the home page. */
async function follow(link: Locator) {
  await link.focus();
  await link.press("Enter");
  await expect(link.page()).toHaveURL(/\/#scan-url$/);
  await link.page().waitForLoadState();
}

for (const from of ["/", "/example/"]) {
  test(`the header's, from ${from}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(from);
    await follow(site(page).getByRole("link", { name: "Scan a page" }));
    await expectTabGoesOnFrom(scanBox(page));
  });

  test(`the footer's, from ${from}`, async ({ page }) => {
    await page.goto(from);
    await follow(footer(page).getByRole("link", { name: "Scan a page" }));
    await expectTabGoesOnFrom(scanBox(page));
  });

  test(`the narrow menu's, from ${from}: the menu shuts and gives the page back`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(from);
    const menu = site(page).getByRole("button", { name: "Menu" });
    await menu.focus();
    await page.keyboard.press("Enter");
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await follow(site(page).getByRole("link", { name: "Scan a page" }));
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("main")).not.toHaveAttribute("inert");
    await expectTabGoesOnFrom(scanBox(page));
  });
}

test("the landing page's last “Scan a page”, back up the same page", async ({ page }) => {
  await page.goto("/");
  const end = page.getByRole("region", { name: "See what a scan measures on your page" });
  await follow(end.getByRole("link", { name: "Scan a page" }));
  await expectTabGoesOnFrom(scanBox(page));
});

/** The landing page's own "Scan a page" links, each as a visitor comes to it, well down the page. */
const SCAN_LINKS = [
  {
    name: "the closing band's",
    width: 1280,
    reach: async (page: Page) =>
      page.getByRole("region", { name: "See what a scan measures on your page" }).getByRole("link"),
  },
  { name: "the footer's", width: 1280, reach: async (page: Page) => scanLink(footer(page)) },
  { name: "the header's", width: 1280, reach: async (page: Page) => scanLink(site(page)) },
  {
    name: "the narrow menu's",
    width: 390,
    reach: async (page: Page) => {
      await site(page).getByRole("button", { name: "Menu" }).click();
      return scanLink(site(page));
    },
  },
];

function scanLink(within: Locator): Locator {
  return within.getByRole("link", { name: "Scan a page" });
}

/**
 * Clicks one of them and waits until the page is at its very top. Gives whether it glided there:
 * whether the page had yet to leave when the browser put focus on the scan box, which it does as it
 * starts the scroll. A jump is over by then. What is drawn on the way can't tell them apart:
 * WebKit glides in a fifth of a second, and a busy machine may draw none of it (January 2027).
 */
async function glidesToTheTop(page: Page, { width, reach }: (typeof SCAN_LINKS)[number]): Promise<boolean> {
  await page.setViewportSize({ width, height: 800 });
  await page.goto("/");
  await started(page);
  // To the end, then back up a little, which brings the header back.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator("html")).toHaveAttribute("data-header", "hidden");
  await page.evaluate(() => window.scrollBy(0, -50));
  await expect(page.locator("html")).not.toHaveAttribute("data-header");
  const link = await reach(page);
  await link.scrollIntoViewIfNeeded();
  await scanBox(page).evaluate((box) => {
    const places: number[] = [];
    const note = () => places.push(window.scrollY);
    // At the click itself: Playwright may move the page a little to reach the link.
    window.addEventListener("click", note, { capture: true, once: true });
    box.addEventListener("focus", note, { once: true });
    Object.assign(window, { places });
  });
  await link.click();
  await expect(scanBox(page)).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  const [clicked, focused] = await page.evaluate(() => (window as unknown as { places: number[] }).places);
  expect(clicked, "the link is well down the page").toBeGreaterThan(1000);
  return focused! > clicked! / 2;
}

test.describe("with motion on", () => {
  test.use({ reducedMotion: "no-preference" });

  for (const link of SCAN_LINKS) {
    test(`on the landing page, ${link.name} scrolls smoothly up to the top, onto the scan box`, async ({ page }) => {
      expect(await glidesToTheTop(page, link), "glides").toBe(true);
      await expect(scanBox(page)).toBeFocused();
      await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
    });
  }
});

for (const link of SCAN_LINKS) {
  test(`on the landing page, ${link.name} jumps to the top with reduced motion (2.3.3)`, async ({ page }) => {
    expect(await glidesToTheTop(page, link), "glides").toBe(false);
    await expect(scanBox(page)).toBeFocused();
  });
}

test("the landing page's last “Scan a page”, in a very short window: the scan box is in view", async ({ page }) => {
  // A 1280 by 1024 window at 400% zoom.
  await page.setViewportSize({ width: 320, height: 256 });
  await page.goto("/");
  // Before that the browser's own jump shows the box too, with nothing of ours to test.
  await started(page);
  const end = page.getByRole("region", { name: "See what a scan measures on your page" });
  await follow(end.getByRole("link", { name: "Scan a page" }));
  await expect(scanBox(page)).toBeFocused();
  await expect(scanBox(page)).toBeInViewport({ ratio: 1 });
});

test("the narrow menu's “Scan a page” is as wide as the links above it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/");
  await started(page);
  await site(page).getByRole("button", { name: "Menu" }).click();
  const box = async (name: string) => (await site(page).getByRole("link", { name }).boundingBox())!;
  const above = await box("Why not an overlay");
  const button = await box("Scan a page");
  expect([button.x, button.width]).toEqual([above.x, above.width]);
});

test("the overlays page's “Scan a page”, from another page", async ({ page }) => {
  await page.goto("/accessibility-overlays/");
  await follow(page.getByRole("main").getByRole("link", { name: "Scan a page" }));
  await expectTabGoesOnFrom(scanBox(page));
});

test("an example's “Scan your own page”, from another page", async ({ page }) => {
  await page.goto("/example/");
  await follow(page.getByRole("main").getByRole("link", { name: "Scan your own page" }));
  await expectTabGoesOnFrom(scanBox(page));
});
