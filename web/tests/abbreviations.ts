// Every abbreviation the site uses is explained (WCAG 3.1.4, AAA): on the words page, which every
// page's footer links to, or spelled out where it is used. Shared by glossary.test.ts, for Probe's
// words in content/, and sound.ts, for every built page.
import type { Page } from "@playwright/test";
import { GLOSSARY } from "../src/lib/glossary";

/** Two or more capitals in one word, as in WCAG, W3C and the PDF of PDFs. */
const ABBREVIATION = /\b[A-Z][A-Z0-9]*[A-Z](?=s?\b)/g;
/** What a report quotes from the page it is about: that page's words, not the site's. */
const QUOTED = /“[^”]*”/g;

const ENTRIES = GLOSSARY.flatMap(({ words }) => words);

function abbreviationsIn(text: string): string[] {
  return text.match(ABBREVIATION) ?? [];
}

/** The abbreviations in `texts` that nothing explains, once each. */
export function unexplained(texts: string[]): string[] {
  const own = texts.map((text) => text.replace(QUOTED, " "));
  const used = new Set(own.flatMap(abbreviationsIn));
  return [...used].filter((name) => {
    const listed = ENTRIES.some(
      ({ word, means }) => abbreviationsIn(word).includes(name) || means.includes(`${name} (`),
    );
    return !listed && !own.some((text) => text.includes(`(${name})`));
  });
}

/** The page's text, piece by piece, but not its code: a report's comes from the page it is about. */
export function textsOf(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const texts: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode as Text;
      if (text.parentElement?.closest("script, style, template, noscript, pre, code") === null) texts.push(text.data);
    }
    return texts;
  });
}
