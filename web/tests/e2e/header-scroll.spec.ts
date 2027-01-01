// The site header slides away as the page scrolls down and comes back as soon as it scrolls up,
// on every width; on a short window it scrolls away with the page. Whatever is focused or
// linked to is never left under it (2.4.11, 2.4.12).
import { expect, test, type Page } from "@playwright/test";
import { started } from "../started";

// Without the slide, so where the header is can be read the moment it moves.
test.use({ reducedMotion: "reduce" });

const top = (page: Page) => page.locator(".site-header").evaluate((h) => h.getBoundingClientRect().top);
const bottom = (page: Page) => page.locator(".site-header").evaluate((h) => h.getBoundingClientRect().bottom);

/** Opens a page and waits for the header's script to start. */
async function open(page: Page, path: string) {
  await page.goto(path);
  await started(page);
}

/**
 * Turns the wheel down, and waits for the page to get there: Safari's engine glides, and a turn
 * back up part-way only makes it stop sooner, so the page would never have moved up.
 */
async function wheelDown(page: Page) {
  await page.mouse.wheel(0, 1200);
  await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(1200);
}

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 390, height: 800 },
]) {
  test(`hides on a scroll down and shows on a scroll up, ${viewport.width}px wide`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page, "/example/audit/");
    expect(await top(page)).toBe(0);
    await wheelDown(page);
    await expect.poll(() => bottom(page)).toBeLessThanOrEqual(0);
    await expect(page.locator("html")).toHaveAttribute("data-header", "hidden");
    await page.mouse.wheel(0, -200);
    await expect.poll(() => top(page)).toBe(0);
    await expect(page.locator("html")).not.toHaveAttribute("data-header");
    // Still part-way down the page: it sticks there, it didn't just scroll into view.
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
  });
}

test("scrolls away with the page on a short window, so it never covers much of it", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 380 });
  await open(page, "/example/audit/");
  await wheelDown(page);
  await expect.poll(() => bottom(page)).toBeLessThanOrEqual(0);
  await page.mouse.wheel(0, -200);
  await page.waitForTimeout(200);
  expect(await bottom(page)).toBeLessThanOrEqual(0);
  expect(await page.locator(".site-header").evaluate((h) => getComputedStyle(h).position)).toBe("static");
});

test("comes back when focus moves into it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, "/example/audit/");
  await wheelDown(page);
  await expect.poll(() => bottom(page)).toBeLessThanOrEqual(0);
  await page.locator(".site-header .brand").focus();
  await expect.poll(() => top(page)).toBe(0);
});

// The Menu button and the links behind it, on a phone. Using the menu leaves focus on its button,
// and the header used to stay put for as long as anything in it had focus: once the menu had been
// used, it covered the top of the phone's screen on the way down too (Jordan, January 2027).
test.describe("once the menu has been used", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  const menu = (page: Page) => page.getByRole("navigation", { name: "Site" }).getByRole("button", { name: "Menu" });
  const gone = (page: Page) => expect.poll(() => bottom(page)).toBeLessThanOrEqual(0);

  test("still hides on a scroll down and shows on a scroll up, when a finger or a mouse used it", async ({ page }) => {
    await open(page, "/example/audit/");
    await menu(page).click();
    await expect(menu(page)).toHaveAttribute("aria-expanded", "true");
    await menu(page).click();
    await expect(menu(page)).toHaveAttribute("aria-expanded", "false");
    await wheelDown(page);
    await gone(page);
    await page.mouse.wheel(0, -200);
    await expect.poll(() => top(page)).toBe(0);
  });

  test("still hides on the page a link in it led to", async ({ page }) => {
    await open(page, "/example/audit/");
    await menu(page).click();
    await page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Why not an overlay" }).click();
    await expect(page).toHaveURL(/\/accessibility-overlays\/$/);
    await expect(menu(page)).toHaveAttribute("aria-expanded", "false");
    await wheelDown(page);
    await gone(page);
  });

  test("stays while the keyboard's focus is in it, so its ring is never slid out of sight (2.4.11)", async ({
    page,
  }) => {
    await open(page, "/example/audit/");
    await menu(page).focus();
    await page.keyboard.press("Enter");
    await expect(menu(page)).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(menu(page)).toBeFocused();
    await wheelDown(page);
    // Long enough for the header to have followed the scroll, had it been going to.
    await page.waitForTimeout(200);
    expect(await top(page)).toBe(0);
  });

  test("comes back when the button it hid with focus on is used, so the button is in sight", async ({ page }) => {
    const click = () => menu(page).evaluate((button: HTMLButtonElement) => button.click());
    for (const { use, act, opens } of [
      { use: "Enter", act: () => page.keyboard.press("Enter"), opens: true },
      { use: "a click from a screen reader or voice control", act: click, opens: true },
      // A key that does nothing to the button still draws its focus ring, in some browsers
      // (CodeRabbit on #178).
      { use: "Escape", act: () => page.keyboard.press("Escape"), opens: false },
    ]) {
      await open(page, "/example/");
      // The link to the page you are on, which hands focus to the button in every browser: Safari
      // gives a button that is clicked none.
      await menu(page).click();
      await page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Example report" }).click();
      await expect(menu(page)).toBeFocused();
      await wheelDown(page);
      await gone(page);
      await act();
      await expect(menu(page), use).toHaveAttribute("aria-expanded", String(opens));
      await expect.poll(() => top(page), use).toBe(0);
    }
  });
});

test("leaves a control focused above the window clear of the header that comes back (2.4.11)", async ({ page }) => {
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 390, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await open(page, "/example/audit/");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.locator("html")).toHaveAttribute("data-header", "hidden");
    // Focusing it scrolls the page up to it, which brings the header back.
    const control = page.getByTestId("top-fixes").getByRole("link", { name: "What to fix first" });
    await control.focus();
    await expect.poll(() => top(page)).toBe(0);
    // Clear of the header and of the report's tab bar under it (which sticks on the wide window).
    const edge = await page.evaluate(() =>
      Math.max(
        document.querySelector(".site-header")!.getBoundingClientRect().bottom,
        getComputedStyle(document.querySelector(".report-tabs")!).position === "sticky"
          ? document.querySelector(".report-tabs")!.getBoundingClientRect().bottom
          : 0,
      ),
    );
    await expect.poll(() => control.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(edge);
  }
});

/** The bottom of whatever sticks over the top of the page: the header, and the report's tab bar. */
const coverBottom = (page: Page) =>
  page.evaluate(() =>
    Math.max(
      document.querySelector(".site-header")!.getBoundingClientRect().bottom,
      document.querySelector(".report-tabs")!.getBoundingClientRect().bottom,
    ),
  );

test("leaves a heading it links to from far down the page clear of the header that comes back", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, "/example/audit/");
  const link = page.getByTestId("top-fixes").getByRole("link", { name: "What to fix first" });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator("html")).toHaveAttribute("data-header", "hidden");
  // Up to "What to fix first": the page scrolls up, so the header comes back over it.
  await link.click();
  await expect(page.locator("#fix-first-heading")).toBeFocused();
  await expect.poll(() => top(page)).toBe(0);
  const covered = await coverBottom(page);
  await expect
    .poll(() => page.locator("#fix-first-heading").evaluate((h) => h.getBoundingClientRect().top))
    .toBeGreaterThanOrEqual(covered);
});
