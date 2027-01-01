# Screen reader passes

What a screen reader said on this site, step by step, newest first. How to run one is in
ENGINEERING.md §6. An automated scan can't show a page is accessible, and neither can one pass
with one screen reader: this is what was heard, not a verdict on the site.

## 1 January 2027, before releasing the site review's fixes: NVDA 2026.3.2 with Chromium 161 on Windows 11

**How.** Run by an agent on `out-scan/` built from `staging` at `128f4c0` (PR #174). All 27 steps
ran with no errors. Another window took the foreground during the first two, so those and the third
were run again on their own; the results below are from that second run.

| Step | What NVDA said (shortened) | Against what a person should hear |
|---|---|---|
| The page opens; the skip link, then Tab | "Skip to main content, same page, link"; Enter: the h1, "heading, level 1"; Tab: "Scan a page, form landmark", then the address field with its hint | As expected |
| The scan box, sent empty | "Enter the address of the page to scan." | As expected |
| The scan box, sent with "not a url" | "Starting the scan.", then "Enter the address of a web page, starting with https://." | As expected. "Starting the scan." comes first, as the box stays busy until the scanner answers |
| A scan from start to report | "Starting the scan."; "Now: Queued.", "Starting browser.", "Loading page.", "Measuring.", once each; then the report's h1 | As expected |
| A scan that fails | The same stages, then "The scan didn’t finish", why, level 1. Tab: "Scan a different address, link", "Scan again, button", "What the scanner said, button, collapsed"; Enter: "expanded" | As expected |
| What to fix first, line by line | "Clears 1 failure", with its space | As expected: the fix of 26 December, heard for the first time |

The other steps were read through for anything new that sounded wrong, and nothing was found.

**Still so:** the dropped space in a scan's steps ("Queued(done)"); the problem under the scan box
read twice when focus is in it; a failed scan opened from its link read before its result is there.

**Not covered:** what #174 added that the script has no step for (an earlier scan given again within
the hour, a screenshot that can't be loaded, the notice that scanning is closed), VoiceOver, a
phone's own screen reader, NVDA's Elements List, and a person's own ears.

## 26 December 2026, after the report's phone changes: NVDA 2026.3.2 with Chromium 161 on Windows 11

**How.** Run once by an agent on `out-scan/` built from `feature/mobile-report-spacing` (9f82004),
with four new steps for the controls that changed.

| Step | What NVDA said (shortened) | Against what a person should hear |
|---|---|---|
| The report's "i" at 390px | "What each count is made of, button, collapsed"; Enter: "expanded"; Escape: "collapsed" | As expected. What opened isn't read by itself, as before |
| What to fix first, line by line | "Darken grey text #777777 to #707070 (AA), heading level 3"; "graphic, Now: text grey (#777777) on very light grey (#f5f5f5)", "Now 4.10:1"; "AA fix 4.54:1"; "AA needs 4.5:1. Numbers are the lowest measured."; "AA, smallest change: 4.54:1"; "Copy CSS, AA colour for #777777, button" | As expected |
| Copy a fix's CSS | "Copied."; "Copied, AA colour for #777777" | As expected |
| The same, where the browser refuses | "Couldn't copy: select the text and copy it by hand." | As expected |
| Copy the agent prompt | "You copied the prompt."; "Copied, for your agent" | As expected |

The other steps ran too, with no errors, and were read through for anything new that sounded wrong.

**What sounded wrong, and is fixed (not heard again since):** "Clears1 failure", in What to fix
first. NVDA drops a space that is a piece of text of its own.

**Still so:** the same dropped space in a scan's steps ("Queued(done)") and a check's pages
("busy.test(Done)").

**Not covered:** VoiceOver, a phone's own screen reader, NVDA's Elements List, and a person's own ears.

## 10 December 2026, after the redesign: NVDA 2026.3.2 with Chromium 159 on Windows 11

**How.** Run twice by an agent on `out-scan/` built from `feature/redesign`: once to hear what was
wrong, once after fixing it. The script now also presses NVDA's own reading keys (H, D, T, the
arrows, Ctrl+Alt+arrows), through Windows, so headings, landmarks, lists and tables are heard as a
person reading the page hears them.

| Step | What NVDA said (shortened) | Against what a person should hear |
|---|---|---|
| Landing page, by headings and landmarks | One level 1, then levels 2 and 3 in order; banner, "Site, navigation landmark", main, "Scan a page, form", then each section by its heading | As expected |
| The contrast slider | "Text colour, slider, #6a6796, 2.93:1. Too faint for AA…"; an arrow key: the new colour and ratio alone. "Smallest change for AAA, button"; Enter: "7.07:1. Reaches the AAA contrast level." | As expected |
| The pretend overlay | "Turn the overlay on, button"; Enter: "Easier to see, in this browser only. Every problem is still in the code." | As expected |
| An example report's overview | "Counts, list with 3 items. 7, Failed, Below the level required"; the squares not read. The grid: "table with 5 rows and 4 columns", each cell with its principle and level: "AA, column 3, 6 failed 2 for a person to check" | As expected |
| Findings | "6.89:1, “Grey 5a5a5a”, Paragraph, needs 7:1 (1.4.6), Level AAA, button, collapsed, heading level 3"; Enter: "expanded". A level filter: "A only, toggle button, not pressed"; Enter: "Failed: showing 0 of 7…", "pressed". "More filters, button, collapsed"; Enter: "expanded" | As expected |
| Coverage | "Partly checked (32), toggle button, not pressed"; Enter: "Showing 32 of 86 criteria.", "pressed". "Operable, 18 of 34 criteria, button, collapsed" | As expected |
| The Keyboard tab's filter | "10 with something found, toggle button"; Enter: "Showing 10 of 19 stops.", "pressed" | As expected |
| A failed scan, read on from its heading | "How far the scan got, list with 4 items. Queued (done)… Loading page (stopped here)", why, "Measuring (not done)", then "What you can do", list with 2 items | As expected (heard on the first run) |
| Several pages, running then done | "2 of 5 pages finished.", then the list with each page's state. Done: "table with 7 rows and 4 columns", each cell with its page and column | As expected |
| A missing page | The h1 in words, then the scan box; the big 404 not read | As expected |

**What sounded wrong on the first run, and is fixed:**
- Pieces of text drawn apart ran together: "7FailedBelow the level required", "LevelAA". The space
  between them is layout, which isn't read out. `components/ui/Pause.tsx` puts a comma there.
- The slider said its colour twice at every step, as it was in the label as well as the value.
- The Keyboard tab's filter changed the list and said nothing.

**Still so:** a section named by its heading is read twice, as before. The problem under the scan
box is read twice when focus is in it. A failed scan opened from its link is read before the
scanner has answered, so the failure comes after the footer.

**Not covered:** VoiceOver, NVDA's Elements List, and a person's own ears.

## 10 December 2026, after the failed scan's new page: NVDA 2026.3.2 with Chromium 159 on Windows 11

**How.** As in the passes below, run by an agent on `out-scan/` built from
`feature/scan-failed-steps` (on `staging` at `8d1b189`), with two new steps for a scan that fails.

| Step | What NVDA said (shortened) | Against what a person should hear |
|---|---|---|
| 11. A scan that fails, then Tab | "Now: Queued.", "Now: Starting browser.", "Now: Loading page.", "Now: Measuring.", each once. Then "main landmark, The scan didn't finish, heading", why ("The site showed a bot check instead of its page, so there was nothing to scan."), "level 1". Tab: "What the scanner said, button, collapsed"; Enter: "expanded". Tab: "Scan a different address, link". Tab: "Scan again, button" | As expected |
| 12. A failed scan's page opens from its link | "Scan report", the header's links, "main landmark, heading, level 1, Scan report", then the footer | The failure was not heard (below) |

Steps 1 to 10 sounded as they did in the passes below.

**What sounded wrong:**
- **On the first run, a person watching a scan fail heard only that it failed.** Focus goes to
  the heading, and Tab goes past the reason in the list under it. Fixed and run again: the reason
  now describes the heading (`aria-describedby`), as in step 11.
- **Opening a failed scan's link, NVDA read the page from before the scan's answer arrived** (the
  heading "Scan report") and went on to the footer. The live region's "The scan didn't finish."
  was not heard. Neither the live region nor how the page loads is new in this change.

**Not covered:** the list of steps itself was not heard. Reading on from the heading takes NVDA's
own keys, which the script can't press; what it says is known only from the accessibility tree.

## 3 December 2026, after the skip link change: NVDA 2026.3.2 with Chromium 159 on Windows 11

**How.** As in the pass below, on `out-scan/` built from `fix/skip-link-heading` (on `staging`
at `7d8ac53`). The skip link now takes focus to the page's h1 (`web/src/components/SkipLink.tsx`)
instead of to `main`.

| Step | What NVDA said (shortened) | Against what a person should hear |
|---|---|---|
| 2. First Tab, Enter, Tab | "Skip to main content, same page, link". After Enter: "main landmark, Check a web page against WCAG 2.2, and see how to fix what fails., region", the same words again, "heading, level 1". The next Tab: "Scan a page, form landmark. Address of the page to scan, edit", its hint, "blank" | As expected: the heading, not the whole of main |

Steps 1 and 3 to 10 sounded as they did in the pass below.

**What sounded wrong or long:** the heading's words are said twice. Its section is named by the
heading (`aria-labelledby`), so NVDA reads the section's name as it enters it, then the focused
heading. Kept: the section's name is what a list of landmarks shows.

## 3 December 2026: NVDA 2026.3.2 with Chromium 159 on Windows 11

**How.** An agent (Claude Code) ran `web/scripts/nvda-pass.mjs` on `out-scan/` with the mock
API, built from `staging` at `43f4572`. NVDA ran with its voice muted, and what it said was read
from its log. That is the same text its Speech Viewer shows. The keys went to the page through
Playwright, so NVDA was in browse mode, but none of its own commands were pressed.

| Step | What NVDA said (shortened) | Against what a person should hear |
|---|---|---|
| 1. The landing page opens | The page title. "Skip to main content, same page, link". "banner landmark". "Site, navigation landmark, list with 3 items". "main landmark". "heading, level 1, Check a web page against WCAG 2.2…" | As expected |
| 2. First Tab, Enter, Tab | "Skip to main content, same page, link". After Enter: "main landmark", then the whole of main in one go (below). The next Tab: "Scan a page, form landmark. Address of the page to scan, edit", its hint, "blank" | The skip works; the read-out after it is long |
| 3. The scan box, empty, then "not a url" | "Enter the address of the page to scan.", then the same with the hint. Then "Enter the address of a web page, starting with https://.", twice the same way | The problem is read at once, twice (below) |
| 4. The footer's "Scan a page", Enter, Tab | After Enter: "main landmark … Scan a page, form landmark. Address of the page to scan, edit, invalid entry", the problem and hint, "not a url". Tab: "Scan, button" | As expected: focus goes into the box, which is reported invalid |
| 5. The first FAQ question (open on load) | "Does a clean scan mean there is nothing left to fix?, button, expanded, heading, level 3". Enter: "collapsed" | As expected |
| 6. Narrow window: Menu, Enter, Escape | "Site, navigation landmark, Menu, button, collapsed". Enter: "expanded". Escape: "collapsed", and nothing else, so focus stayed on Menu | As expected |
| 7. An example report opens | The title. "Example report, link, current page". "heading, level 1, Demo page". "In this report, navigation landmark, list with 9 items. Overview, same page, link, current page" | As expected |
| 8. A findings filter, ArrowDown | "WCAG level, combo box, All levels (A, AA and AAA), collapsed". ArrowDown: "Failed: showing 6 of 7. Filtered to level A and AA.", then "A and AA" | As expected: the count is read without focus moving |
| 9. Copy prompt | "Copy prompt, for your agent, button". Enter: "Prompt copied.", then "Copied, for your agent" | Works, said twice (below) |
| 10. A scan from start to report | "Now: Queued.", "Now: Starting browser.", "Now: Loading page.", "Now: Measuring.", each once. "The scan is done. The report is below." Then "main landmark, Fix groups fixture, heading, level 1" | As expected |

**What sounded wrong or long:**
- **After the skip link, NVDA reads all of main.** `<main id="main" tabIndex={-1}>`
  (`web/src/app/layout.tsx`) takes focus, and NVDA reads a focused container's whole text. The
  skip itself works: the next Tab is in main. Changing it (for example, pointing the skip link at
  each page's first heading) would change every page and the specs that hold the skip link, so
  it is left for a decision. Since changed: the skip link goes to the h1 (the pass above).
- **The scan box's problem is said twice.** The `role="alert"` reads it, then NVDA reads the
  field's new description (`aria-describedby`). Kept: the alert is what other screen readers
  announce, and the description is what is read when someone comes back to the field.
- **"Copied" is said twice.** First the status "Prompt copied.", then NVDA reads the focused
  button's new name. Kept: VoiceOver doesn't announce a focused button's name change, so the
  status is what it relies on.
- "English (not supported)" in step 1 is NVDA's muted voice saying it has no English voice. It
  is not from the site.

**Not covered by this pass:**
- Tabbing through every stop on a page (NVDA step 3 in ENGINEERING.md §6). Only the stops in the
  steps above were heard.
- NVDA's own browse-mode commands: H and D to move by heading and landmark, and the NVDA+F7
  lists (NVDA steps 1 and 2 in ENGINEERING.md §6). Headings and landmarks were read in order as
  each page loaded, but moving by them was not tried.
- Firefox, JAWS and Narrator.
- VoiceOver on macOS and iOS, which needs a Mac or an iPhone.
- A real Windows high-contrast theme. The browser tests emulate forced colours.
- A person listening: speed, how much is said, and whether it makes sense by ear.
