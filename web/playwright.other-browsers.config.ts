import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config";

// What a visitor does on the site, in Firefox and in WebKit, the engine Safari runs on:
// `npm run test:other-browsers`, on the same two builds as every other browser test. A config of its
// own, so that `npx playwright test` stays Chromium only, and CI runs this beside it, not after it
// (.github/workflows/other-browsers.yml).
//
// These are the same specs, less the files and the tests named below. A new spec runs here unless
// it is added to the list, and a test renamed drops off its own: each then fails here if it can't.
const LEFT_OUT = [
  // Only Chromium reports layout shifts.
  "**/layout-shift.spec.ts",
  "**/layout-shift-scan.spec.ts",
  // Five minutes a browser. Of what they hold every page to, zoom and touch-targets do run here.
  "**/every-page.spec.ts",
  "**/every-page-scan.spec.ts",
  // What the site is built with and its server sends, whichever browser asks.
  "**/brand.spec.ts",
  "**/no-github.spec.ts",
  "**/prefetch.spec.ts",
];

/** They need what only Chromium's Playwright has. */
const CHROMIUM_TOOLS = [
  // Setting the browser's own text size.
  /text at 2\d0% on a/,
  // Reading the clipboard.
  /copies the CSS fix line/,
  /copies in a browser with no Clipboard API/,
  /its Copied tick and word show on the indigo/,
  /copies the same prompt/,
  /copies the finding as an issue and as Markdown/,
  /Copy link shows Copied on the button/,
  /Copy link keeps the focus ring's white gap once copied/,
  /says Copied again for every copy/,
  // Pixels decoded in the page's own worker canvas, and forced colours: WebKit has none, and
  // Firefox stands in a theme of its own, whose highlight is under 3:1 against its text.
  /forced colours/,
  /the tick is there only while the box is ticked/,
  /the ring of a scan starting keeps its gap/,
];

/** They pin what each browser may do its own way. */
const CHROMIUM_WAYS = [
  // Sliding to a height that isn't a number: other browsers open the answer at once.
  /slides an answer open and shut, part-way first/,
  /move as they open and shut/,
  // Firefox gives a list that scrolls a Tab stop of its own, before its links.
  /every link can be reached in a short window/,
  // Two messages of the live region sent so close together that a browser may keep only the last.
  /which says each change once/,
];

/**
 * Tab stops at links, and a click focuses the button or link it presses: Safari does neither,
 * unless its settings are changed, so these say nothing about it.
 */
const NOT_SAFARIS_FOCUS = [
  /the skip link lands on/,
  /every control of the report can be reached/,
  /are links to each list, the one showing marked, each a tab stop/,
  /Clear the filters stays in its row, switched off/,
  /never hides what has focus/,
  /folds each group of links behind its title/,
  /the next Tab goes on from that section/,
  /can be used from the keyboard, skipping the switched-off box/,
  /keeps every text at 7:1 and focus visible/,
  /from the keyboard reaches each link/,
  /what each count is made of opens over the page/,
  /close an open finding when one is chosen, leaving focus on it/,
  /choosing a section closes the list and moves focus to its button/,
  /a page check closes the list and marks More; a result keeps focus/,
  /crossing a breakpoint closes the list and moves focus/,
  /controls inside the bar draw their focus ring/,
  /its button turns a pretend overlay on/,
  /an address scanned in the last hour says so on the box/,
  /Scan again on a report scanned in the last hour/,
  /says in plain words why a scan failed/,
  /says how long to wait when too many scans were started/,
  /sends a fresh bot check token with every scan/,
];

const [site, scan] = base.projects!;

export default defineConfig({
  ...base,
  projects: [
    { name: "firefox", device: devices["Desktop Firefox"], skipped: [] },
    { name: "webkit", device: devices["Desktop Safari"], skipped: NOT_SAFARIS_FOCUS },
  ].flatMap(({ name, device, skipped }) => {
    const grepInvert = [...CHROMIUM_TOOLS, ...CHROMIUM_WAYS, ...skipped];
    return [
      {
        ...site,
        name,
        // The other build's specs are left out of this project as they are of Chromium's.
        testIgnore: [site!.testIgnore as RegExp, ...LEFT_OUT],
        grepInvert,
        use: { ...site!.use, ...device },
      },
      {
        ...scan,
        name: `${name}-scan`,
        testIgnore: LEFT_OUT,
        grepInvert,
        use: { ...scan!.use, ...device },
      },
    ];
  }),
});
