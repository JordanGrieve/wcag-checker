// The "Scan a page" links (header, narrow menu, footer, the ways to use it) on the build with the
// hosted scan on: after following one with Enter, the next Tab goes on from the scan box (2.4.3),
// on the home page and from another page. The other links to places: fragment-links.spec.ts.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { expectTabGoesOnFrom } from "../focus";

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

/**
 * Clicks the landing page's last "Scan a page" and waits until the page has stopped at its very
 * top. Gives whether it was ever drawn part-way there: in the middle half of the distance, as
 * Firefox draws a jump in two steps, the first close to where it ends.
 */
async function glidesToTheTop(page: Page): Promise<boolean> {
  await page.goto("/");
  const link = page
    .getByRole("region", { name: "See what a scan measures on your page" })
    .getByRole("link", { name: "Scan a page" });
  await link.scrollIntoViewIfNeeded();
  const from = await page.evaluate(() => {
    const drawn: number[] = [];
    const record = () => {
      drawn.push(window.scrollY);
      requestAnimationFrame(record);
    };
    record();
    Object.assign(window, { drawn });
    return window.scrollY;
  });
  expect(from, "the link is well down the page").toBeGreaterThan(1000);
  await link.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  const drawn = await page.evaluate(() => (window as unknown as { drawn: number[] }).drawn);
  return drawn.some((y) => y > from * 0.25 && y < from * 0.75);
}

test.describe("with motion on", () => {
  test.use({ reducedMotion: "no-preference" });

  test("the landing page's last “Scan a page” scrolls smoothly up to the top, onto the scan box", async ({ page }) => {
    expect(await glidesToTheTop(page), "drawn part-way up").toBe(true);
    await expect(scanBox(page)).toBeFocused();
    await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
  });
});

test("the landing page's last “Scan a page” jumps to the top with reduced motion (2.3.3)", async ({ page }) => {
  expect(await glidesToTheTop(page), "drawn part-way up").toBe(false);
  await expect(scanBox(page)).toBeFocused();
});

test("the landing page's last “Scan a page”, in a very short window: the scan box is in view", async ({ page }) => {
  // A 1280 by 1024 window at 400% zoom.
  await page.setViewportSize({ width: 320, height: 256 });
  await page.goto("/");
  const end = page.getByRole("region", { name: "See what a scan measures on your page" });
  await follow(end.getByRole("link", { name: "Scan a page" }));
  await expect(scanBox(page)).toBeFocused();
  await expect(scanBox(page)).toBeInViewport({ ratio: 1 });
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
