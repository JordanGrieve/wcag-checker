// One finding as Markdown, to paste into a GitHub issue, a ticket or a document. Pure, and
// tested in tests/unit/markdown.test.ts.
//
// Everything that came from the scanned page (its text, selectors, markup, URL, title) is
// untrusted: it goes in a code span or block whose fence is longer than any run of backticks
// inside it, so it can't add formatting, links, images, @mentions or #references. Sentences that
// may quote some of it (a rule's messages) are escaped.
import { inkProperty, knownInkProperty } from "./derive";
import type { DetailFinding } from "./findings";
import { findingLevel } from "./findings";
import {
  criterionLabel,
  colourCode,
  formatRatio,
  formatRequired,
  formatScanDate,
  humanLookAt,
  humanReviewReason,
  ownersWords,
  probeLabel,
  ruleFoundHeading,
  ruleUndecided,
  unavailableFixReason,
} from "./words";

/** The page the finding is on: from the report's target, notice and scan time. */
export interface PageContext {
  url: string;
  title: string;
  scannedAt: string;
  /** The report's own notice (what an automated scan can and can't show). */
  notice: string;
}

/**
 * Plain text, safe inline in Markdown. Line breaks become spaces (a finding's text is one
 * line), and every character Markdown gives a meaning to mid-line is backslash-escaped: emphasis,
 * code, links and images, HTML and entities, tables and strikethrough. GitHub also makes a bare
 * www. address a link, so its dot is escaped, and looks for @someone, a@b.com and #123 after the
 * backslashes are gone, so an empty comment, which shows as nothing, splits those.
 */
export function escapeInline(text: string): string {
  return text
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\\`*_[\](){}<>|~&@#!:$]/g, (c) => `\\${c}`)
    .replace(/(www)\./gi, "$1\\.")
    .replace(/@(?=[a-z0-9])|#(?=\d)/gi, (c) => `${c}<!-- -->`);
}

/** Text in a code span, shown exactly as it is. */
export function codeSpan(text: string): string {
  const flat = text.replace(/[\r\n]+/g, " ");
  const longest = Math.max(0, ...(flat.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  // A space inside each end, which Markdown removes, so text starting or ending with ` (or a
  // space) keeps it.
  const pad = flat === "" || /^[` ]|[` ]$/.test(flat) ? " " : "";
  return `${fence}${pad}${flat}${pad}${fence}`;
}

/** Text in a fenced code block, shown exactly as it is. */
export function codeBlock(text: string, language = ""): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(Math.max(3, longest + 1));
  const body = text.endsWith("\n") ? text : `${text}\n`;
  return `${fence}${language}\n${body}${fence}`;
}

/** A web address as a link when it is a plain http(s) URL, otherwise as code. */
export function urlText(url: string): string {
  return /^https?:\/\/[^\s<>`\\]+$/.test(url) ? `<${url}>` : codeSpan(url);
}

/** The page's own words, shown exactly as they are. */
function pageWords(text: string): string {
  return text.trim() === "" ? "(no text)" : codeSpan(text.trim());
}

function stateWords(item: DetailFinding): string {
  switch (item.state) {
    case "failed":
      return "Failed";
    case "needs-human":
      return "Needs a human: automated checks couldn't decide";
    case "exempt":
      return "Measured, but not required";
  }
}

/** What a finding's title says is wrong, before the element it is about. */
function titleProblem(item: DetailFinding): string {
  switch (item.kind) {
    case "contrast": {
      const f = item.finding;
      return item.state === "exempt"
        ? "Low contrast in a disabled control (not required)"
        : `Text contrast ${formatRatio(f.ratio)}, below ${formatRequired(f.criteria.includes("1.4.3") ? f.requiredAa : f.requiredAaa)}`;
    }
    case "contrast-review":
      return "Check text contrast by eye";
    case "rule":
      return item.finding.description;
  }
}

/** A one-line title, in plain text: the finding's heading on its page. */
export function findingTitle(item: DetailFinding): string {
  if (item.kind === "rule") return `${titleProblem(item)}: ${flat(item.finding.selector)}`;
  const text = item.finding.text.trim();
  return `${titleProblem(item)}: ${text === "" ? "(no text)" : `“${flat(text)}”`}`;
}

/** The same title in Markdown, with the page's own words (its text, or the selector) as code. */
export function findingHeading(item: DetailFinding): string {
  const about = item.kind === "rule" ? codeSpan(item.finding.selector) : pageWords(item.finding.text);
  return `${escapeInline(titleProblem(item))}: ${about}`;
}

function flat(text: string): string {
  return text.replace(/[\r\n\t]+/g, " ");
}

function criteriaWords(item: DetailFinding): string {
  const criteria =
    item.kind === "rule"
      ? item.finding.criteria
      : item.kind === "contrast"
        ? item.finding.criteria
        : item.finding.about.criteria;
  const list = criteria.length === 0 ? "none given" : criteria.map(criterionLabel).join(" and ");
  return `${list}; level ${findingLevel(item)}`;
}

/** The facts: what the element is and what was measured or found. */
function evidenceLines(item: DetailFinding): string[] {
  switch (item.kind) {
    case "contrast": {
      const f = item.finding;
      return [
        `- **Text:** ${pageWords(f.text)}`,
        `- **Text colour:** ${codeSpan(colourCode(f.ink))}`,
        `- **Background (worst pixel):** ${codeSpan(f.ground)}`,
        `- **Contrast:** ${formatRatio(f.ratio)}; required ${formatRequired(f.requiredAa)} (AA), ${formatRequired(f.requiredAaa)} (AAA)`,
        `- **Text size:** ${f.fontSizePx}px, weight ${f.fontWeight}${f.largeText ? " (large text)" : ""}`,
        "",
        "Ground measured from pixels behind the text. Fix re-measured before showing.",
      ];
    }
    case "contrast-review": {
      const f = item.finding;
      return [
        `- **Text:** ${pageWords(f.text)}`,
        `- **Text colour:** ${codeSpan(colourCode(f.ink))}`,
        `- **Background (worst pixel):** ${codeSpan(f.worstGround)}`,
        `- **Contrast:** ${formatRatio(f.worstRatio)} at the worst pixel, ${formatRatio(f.bestRatio)} at the best; required ${formatRequired(f.requiredAa)} (AA), ${formatRequired(f.requiredAaa)} (AAA)`,
      ];
    }
    case "rule": {
      const f = item.finding;
      const lines = [
        `- **${probeLabel(f.probe)} rule:** ${codeSpan(f.rule)} (${escapeInline(f.description)})${f.impact === null ? "" : `, impact ${f.impact}`}`,
      ];
      if (f.messages.length > 0) {
        lines.push("", `${ruleFoundHeading(f.probe)}:`, "", ...f.messages.map((m) => `- ${escapeInline(m)}`));
      }
      if (f.html !== "") {
        lines.push("", "The element's HTML:", "", codeBlock(f.html, "html"));
      }
      return lines;
    }
  }
}

/** A colour that fixes several findings at one level, given once by the list they are in. */
export interface SharedColour {
  level: "AA" | "AAA";
  colour: string;
}

/**
 * The fix, if Probe computed one; for the rest, what a person should do or where to read more.
 * At a level with a `shared` colour, that one is given instead of the finding's own: its own is
 * the smallest change for its background alone, and can be too little on another's.
 */
function fixLines(item: DetailFinding, shared: readonly SharedColour[] = []): string[] {
  switch (item.kind) {
    case "contrast": {
      const f = item.finding;
      if (item.state === "exempt") {
        return ["WCAG doesn't require contrast here: it is text in a disabled control. No fix is needed."];
      }
      // An older report names the property only beside a fix of the finding's own.
      const unsure =
        knownInkProperty(f) !== null
          ? ""
          : ". If the page sets `-webkit-text-fill-color` on this text, set that instead";
      const lines = shared.map(
        ({ level, colour }) =>
          `- ${level}: ${codeSpan(`${inkProperty(f)}: ${colour};`)}, the colour it shares with other items (listed once, above)${unsure}`,
      );
      const isShared = (level: string) => shared.some((colour) => colour.level === level);
      const own = f.fixes.filter((fix) => !isShared(fix.level));
      if (own.length > 0) {
        if (lines.length > 0) lines.push("", "For this item alone, applied in the page and measured again:", "");
        else lines.push("Each colour was applied in the page and measured again:", "");
        for (const fix of own) {
          lines.push(`- ${fix.level}: ${codeSpan(fix.css)} reaches ${formatRatio(fix.measuredRatio)}`);
        }
      }
      for (const gap of f.unavailableFixes.filter((g) => !isShared(g.level))) {
        lines.push(...(lines.length > 0 ? [""] : []), `No ${gap.level} fix shown. ${unavailableFixReason(gap.reason)}`);
      }
      return lines.length > 0 ? lines : ["No fix was computed."];
    }
    case "contrast-review":
      return [
        `**Why automated checks couldn't decide:** ${humanReviewReason(item.finding)}`,
        "",
        `**What a person should look at:** ${humanLookAt(item.finding)}`,
      ];
    case "rule": {
      const f = item.finding;
      const source = f.probe === "axe" ? "axe-core's page describes the rule" : "W3C's page explains the criterion";
      const lines = [
        `WCAG Checker doesn't compute a fix for this rule. ${source} (guidance, not a computed fix): ${urlText(f.helpUrl)}`,
      ];
      if (item.state === "needs-human") {
        lines.unshift(ruleUndecided(f.probe).replace(/’/g, "'"), "");
      }
      return lines;
    }
  }
}

function factLines(item: DetailFinding, page: PageContext | null): string[] {
  const about = item.finding.about;
  return [
    ...(page === null ? [] : [`- **Page:** ${urlText(page.url)}`, `- **Scanned:** ${formatScanDate(page.scannedAt)}`]),
    `- **Element:** ${codeSpan(item.finding.selector)}`,
    `- **State:** ${stateWords(item)}`,
    `- **WCAG:** ${criteriaWords(item)}`,
    `- **Who usually fixes it:** ${ownersWords(about.owners)}`,
    `- **Who it affects:** ${escapeInline(about.affects)}`,
  ];
}

/** The finding as a Markdown section, for a document or a ticket. */
export function findingMarkdown(item: DetailFinding, page: PageContext): string {
  return findingSection(item, page, findingHeading(item));
}

/**
 * The finding as one of a numbered list from one page (lib/agent-prompt.ts), without the page
 * and scan date, which the list states once.
 */
export function numberedFindingMarkdown(
  item: DetailFinding,
  number: number,
  shared: readonly SharedColour[] = [],
): string {
  return findingSection(item, null, `${number}. ${findingHeading(item)}`, shared);
}

function findingSection(
  item: DetailFinding,
  page: PageContext | null,
  heading: string,
  shared: readonly SharedColour[] = [],
): string {
  const lines = [
    `### ${heading}`,
    "",
    ...factLines(item, page),
    "",
    `**What's wrong:** ${escapeInline(item.finding.about.summary)}`,
    "",
    "**Evidence:**",
    "",
    ...evidenceLines(item),
    "",
    item.kind === "contrast" && item.state !== "exempt" ? "**Fix:**" : "**What to do:**",
    "",
    ...fixLines(item, shared),
  ];
  return `${lines.join("\n")}\n`;
}

/** The finding as a GitHub issue: a title line, then the body. */
export function githubIssue(item: DetailFinding, page: PageContext): string {
  const lines = [
    `# ${findingHeading(item)}`,
    "",
    `Found by WCAG Checker on ${page.title.trim() === "" ? "the page" : pageWords(page.title)}.`,
    "",
    ...factLines(item, page),
    "",
    "## What's wrong",
    "",
    escapeInline(item.finding.about.summary),
    "",
    "## Evidence",
    "",
    ...evidenceLines(item),
    "",
    item.kind === "contrast" && item.state !== "exempt" ? "## Fix" : "## What to do",
    "",
    ...fixLines(item),
    "",
    "---",
    "",
    `_${escapeInline(page.notice)}_`,
  ];
  return `${lines.join("\n")}\n`;
}
