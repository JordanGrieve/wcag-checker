import type { Page } from "@playwright/test";

/**
 * Makes the element that opens and shuts with a slide take two seconds over it from now on. A test
 * of what happens while it moves would otherwise pass on a machine too slow to press the key in
 * time. Only that element: with a transition of their own, what is inside it would go later still.
 */
export async function slowSlide(page: Page, selector: string): Promise<void> {
  await page.addStyleTag({ content: `${selector} { transition-duration: 2s !important; }` });
}
