import { expect, type Page } from "@playwright/test";

/** Waits for what opens or shuts with a slide to be still, however slowly the machine draws it. */
export async function slideOver(page: Page, selector: string): Promise<void> {
  const moving = () =>
    page.locator(selector).evaluateAll((all) => all.flatMap((element) => element.getAnimations()).length);
  await expect.poll(moving).toBe(0);
}

/**
 * Holds the next slide of what opens and shuts with one part-way, until endSlide. A test of what
 * happens while it moves would otherwise race it: on a slow machine it was over before the next
 * key. Only that element: with a transition of their own, what is inside it would go later still.
 */
export async function holdSlide(page: Page, selector: string): Promise<void> {
  // One still opening has nothing yet to slide shut.
  await slideOver(page, selector);
  await page.addStyleTag({ content: `${selector} { transition-duration: 3600s !important; }` });
}

/** Takes the held slide to its end, as if its time were up. */
export async function endSlide(page: Page, selector: string): Promise<void> {
  await page.locator(selector).evaluateAll((all) => {
    for (const element of all) for (const slide of element.getAnimations()) slide.finish();
  });
}
