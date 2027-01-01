import { expect, type Page } from "@playwright/test";

/**
 * Waits for React to have taken over the header, the footer and what is between them. A key pressed
 * before that does nothing, which on a slow machine is a test pressing one as soon as the page has
 * loaded. HeaderScroll measures the header as it starts, which is the first sign of it on the page.
 */
export async function started(page: Page): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--header-now")))
    .not.toBe("");
}
