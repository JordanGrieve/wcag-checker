// What the overview shows, worked out from a report. Pure functions, tested in tests/unit.
// Nothing here adds to the report's findings or ranks them differently: the engine ranks fix
// groups, and the viewer shows them in its order.
import { colourName, lighter } from "./colour";
import { describeElement, elementCounts } from "./element";
import { findingAnchor } from "./finding-key";
import type { ContrastFinding, FixGroup, Report, RuleFinding } from "./report";
import {
  colourCode,
  contrastNeeds,
  formatRatio,
  probeLabel,
  type RuleProbe,
  truncate,
  unavailableGroupFixReason,
} from "./words";

export interface Counts {
  failed: { total: number; contrast: number; axe: number; interaction: number; reflow: number };
  needsHuman: {
    total: number;
    contrast: number;
    axe: number;
    interaction: number;
    reflow: number;
    structure: number;
    alt: number;
  };
  notTested: { total: number; contrast: number };
  exempt: number;
  /** False when axe-core didn't run, so its rules weren't checked at all. */
  axeRan: boolean;
  /** False when the keyboard walk and voice control check didn't run (a report from before they existed). */
  interactionRan: boolean;
  /** False when the reflow check didn't run (a report from before it existed). */
  reflowRan: boolean;
  /** False when the page structure check didn't run (a report from before it existed). */
  structureRan: boolean;
  /** False when the alt text alerts didn't run (a report from before they existed). */
  altRan: boolean;
}

export function countsFor(report: Report): Counts {
  const axeFailed = report.axe?.failed.length ?? 0;
  const axeHuman = report.axe?.needsHuman.length ?? 0;
  const interactionFailed = report.interaction?.failed.length ?? 0;
  const interactionHuman = report.interaction?.needsHuman.length ?? 0;
  const reflowFailed = report.reflow?.failed.length ?? 0;
  const reflowHuman = report.reflow?.needsHuman.length ?? 0;
  const structureHuman = report.structure?.needsHuman.length ?? 0;
  const altHuman = report.images?.needsHuman.length ?? 0;
  return {
    failed: {
      total: report.failed.length + axeFailed + interactionFailed + reflowFailed,
      contrast: report.failed.length,
      axe: axeFailed,
      interaction: interactionFailed,
      reflow: reflowFailed,
    },
    needsHuman: {
      total: report.needsHuman.length + axeHuman + interactionHuman + reflowHuman + structureHuman + altHuman,
      contrast: report.needsHuman.length,
      axe: axeHuman,
      interaction: interactionHuman,
      reflow: reflowHuman,
      structure: structureHuman,
      alt: altHuman,
    },
    notTested: { total: report.notTested.length, contrast: report.notTested.length },
    exempt: report.exempt.length,
    axeRan: report.axe !== null,
    interactionRan: report.interaction !== null,
    reflowRan: report.reflow !== null,
    structureRan: report.structure !== null,
    altRan: report.images !== null,
  };
}

/**
 * One sample in a fix group: the page's own text in `ink` on `ground`, with what was measured.
 * The sample is a picture; its title, ratio and colours are always written beside it too.
 */
export interface Swatch {
  ink: string;
  ground: string;
  /** "Now" or "AAA fix". */
  title: string;
  /** The ratio measured in the page ("6.10:1"), or null when there is none for this sample. */
  ratio: string | null;
  /** Text from the page, drawn in the sample. */
  text: string;
}

export interface ContrastGroupView {
  kind: "contrast";
  id: string;
  level: FixGroup["level"];
  criteria: string[];
  count: number;
  ink: string;
  headline: string;
  /** The ink as it is now, once per distinct ground, with the lowest ratio measured there. */
  now: Swatch[];
  /**
   * The pair drawn beside the fix: the lowest contrast measured in the group, and the first fix on
   * the same background with the lowest it reached on any. Null when there is nothing to draw.
   */
  sample: { now: Swatch; fixed: Swatch | null; needs: string } | null;
  /** One entry per level that has a shared colour; `ratio` is the lowest it reached on any member. */
  fixes: {
    level: "AA" | "AAA";
    colour: string;
    css: string;
    ratio: string;
    swatches: Swatch[];
    verified: string;
  }[];
  /** Levels with no shared colour, in plain words; levels with the same reason share one entry. */
  unavailable: { levels: string; reason: string }[];
  members: Member[];
  /** What the group's failures are, in a few words: the page's own texts, or kinds of element. */
  affected: string;
}

/** A rule group: axe-core's rule, or one of Probe's keyboard and voice rules. */
export interface RuleGroupView {
  kind: "rule";
  /** Whose rule it is: axe-core's, or Probe's keyboard or voice control check. */
  probe: RuleProbe;
  id: string;
  level: FixGroup["level"];
  criteria: string[];
  count: number;
  rule: string;
  description: string;
  helpUrl: string | null;
  headline: string;
  members: Member[];
  /** What the group's failures are, in a few words: "2 images". */
  affected: string;
}

export type GroupView = ContrastGroupView | RuleGroupView;

/** A failure in a group: its text (contrast) or element (a rule), the element in words, and its selector. */
export interface Member {
  label: string;
  /** The element in plain words (lib/element.ts): 'paragraph “Work”'. */
  element: string;
  selector: string;
  /** The finding's anchor (finding-key.ts): #<anchor> opens its detail. */
  anchor: string;
}

/** How many quoted texts a summary names before "and N more". */
const AFFECTED_NAMED = 3;

/** The page's own texts, quoted, a few of them: '“Work”, “About”, “Built by hand” and 5 more'. */
function quotedTexts(texts: readonly string[]): string {
  const unique = [...new Set(texts.map((t) => t.replace(/\s+/g, " ").trim()).filter((t) => t !== ""))];
  if (unique.length === 0) return "text with no characters WCAG Checker could read";
  const named = unique.slice(0, AFFECTED_NAMED).map((t) => `“${truncate(t, 28)}”`);
  const more = unique.length - named.length;
  if (more > 0) return `${named.join(", ")} and ${more} more`;
  const last = named.pop();
  return named.length === 0 ? `${last}` : `${named.join(", ")} and ${last}`;
}

/**
 * Whether one change clears the whole group: a rule, or a contrast group with a shared colour. A
 * contrast group with no shared colour only holds its failures together.
 */
export function groupClears(group: GroupView): boolean {
  return group.kind === "rule" || group.fixes.length > 0;
}

export function groupViews(report: Report): GroupView[] {
  return report.fixGroups.map((group) => groupView(report, group));
}

export function groupView(report: Report, group: FixGroup): GroupView {
  if (group.kind === "axe-rule" || group.kind === "interaction-rule" || group.kind === "reflow-rule") {
    return ruleGroupView(report, group);
  }
  return contrastGroupView(report, group);
}

function contrastGroupView(report: Report, group: FixGroup): ContrastGroupView {
  const contrast = group.contrast;
  if (contrast === null) {
    throw new Error(`Fix group ${group.id} is a contrast group with no contrast details.`);
  }
  const members = group.findings.map((index) => memberFinding(report.failed, index, group.id));

  // The page's own text on each ground (the member with the lowest ratio there), and that ratio.
  const onGround = (ground: string) => {
    const here = members.filter((m) => m.ground === ground);
    const worst = here.reduce<ContrastFinding | null>((w, m) => (w === null || m.ratio < w.ratio ? m : w), null);
    return {
      ratio: worst === null ? null : formatRatio(worst.ratio),
      text: worst?.text.trim() || members[0]?.text.trim() || "Sample text",
    };
  };
  const now = contrast.grounds.map((ground): Swatch => {
    const { ratio, text } = onGround(ground);
    return { ink: contrast.ink, ground, title: "Now", ratio, text };
  });

  const properties = [...new Set(members.map(inkProperty))];
  const fixes = contrast.fixes.map((fix) => ({
    level: fix.level,
    colour: fix.colour,
    // Members can need different properties: together they set the colour on every one.
    css: properties.map((property) => `${property}: ${fix.colour};`).join(" "),
    ratio: formatRatio(fix.measuredWorstRatio),
    swatches: contrast.grounds.map((ground): Swatch => ({
      ink: fix.colour,
      ground,
      title: `${fix.level} fix`,
      ratio: null,
      text: onGround(ground).text,
    })),
    verified:
      group.count === 1
        ? `Verified: applied and measured again in the page, the contrast was ${formatRatio(fix.measuredWorstRatio)}.`
        : `Verified: applied to all ${group.count} together and measured again in the page, ` +
          `the lowest contrast was ${formatRatio(fix.measuredWorstRatio)}.`,
  }));

  // "No shared AA or AAA colour" once, rather than the same reason twice.
  const unavailable: { levels: string; reason: string }[] = [];
  for (const reason of new Set(contrast.unavailableFixes.map((gap) => gap.reason))) {
    const levels = contrast.unavailableFixes.filter((gap) => gap.reason === reason).map((gap) => gap.level);
    unavailable.push({ levels: levels.join(" or "), reason: unavailableGroupFixReason(reason) });
  }

  return {
    kind: "contrast",
    id: group.id,
    level: group.level,
    criteria: group.criteria,
    count: group.count,
    ink: contrast.ink,
    headline: contrastHeadline(contrast.ink, fixes),
    now,
    sample: groupSample(group.level, members, now, fixes),
    fixes,
    unavailable,
    members: members.map((m) => ({
      label: m.text === "" ? "(no text)" : m.text,
      element: describeElement({ selector: m.selector, text: m.text }),
      selector: m.selector,
      anchor: findingAnchor(m),
    })),
    affected: quotedTexts(members.map((m) => m.text)),
  };
}

/**
 * The CSS property that sets a finding's text colour: `-webkit-text-fill-color` where the page has
 * one, as `color` does nothing under it. Null when the report can't say: before December 2026 a
 * report gave it only in the finding's own fixes, and some findings have none.
 */
export function knownInkProperty(finding: ContrastFinding): string | null {
  const { inkProperty: reported }: { inkProperty?: string } = finding;
  return reported ?? finding.fixes[0]?.property ?? null;
}

/** The property to write in CSS: the usual `color` when the report can't say. */
export function inkProperty(finding: ContrastFinding): string {
  return knownInkProperty(finding) ?? "color";
}

/** The group's worst text now, and with its first fix, with the contrast that level needs. */
function groupSample(
  groupLevel: FixGroup["level"],
  members: ContrastFinding[],
  now: Swatch[],
  fixes: ContrastGroupView["fixes"],
): ContrastGroupView["sample"] {
  const worst = members.reduce<ContrastFinding | null>((w, m) => (w === null || m.ratio < w.ratio ? m : w), null);
  const index = now.findIndex((swatch) => swatch.ground === worst?.ground);
  const sample = now[index];
  if (sample === undefined) return null;
  const fix = fixes[0];
  const after = fix?.swatches[index];
  const level = fix?.level ?? (groupLevel === "AAA" ? "AAA" : "AA");
  const required = members.map((m) => (level === "AAA" ? m.requiredAaa : m.requiredAa));
  return {
    now: sample,
    fixed: fix === undefined || after === undefined ? null : { ...after, ratio: fix.ratio },
    needs: contrastNeeds(level, required),
  };
}

/**
 * "Lighten blue-grey text #9397ab to #abb0c4 (AAA)": the change in words, with the colours as
 * the CSS has them. "Change" when the direction isn't clear (see-through ink, or as light).
 */
function contrastHeadline(ink: string, fixes: { level: string; colour: string }[]): string {
  const from = colourCode(ink);
  const name = colourName(ink, true) ?? "coloured";
  const [first, second] = fixes;
  if (first === undefined) {
    return `${name.charAt(0).toUpperCase()}${name.slice(1)} text ${from}: no single replacement colour`;
  }
  const direction = from === ink ? lighter(ink, first.colour) : null;
  const verb = direction === true ? "Lighten" : direction === false ? "Darken" : "Change";
  const to =
    second === undefined
      ? `${first.colour} (${first.level})`
      : `${first.colour} (${first.level}) or ${second.colour} (${second.level})`;
  return `${verb} ${name} text ${from} to ${to}`;
}

function ruleGroupView(report: Report, group: FixGroup): RuleGroupView {
  const rule = group.rule;
  if (rule === null) {
    throw new Error(`Fix group ${group.id} is a rule group with no rule details.`);
  }
  const failed =
    (group.kind === "axe-rule"
      ? report.axe?.failed
      : group.kind === "reflow-rule"
        ? report.reflow?.failed
        : report.interaction?.failed) ?? [];
  const findings = group.findings.map((index): RuleFinding => memberFinding(failed, index, group.id));
  const members = findings.map((finding) => ({
    label: finding.html === "" ? finding.selector : finding.html,
    element: describeElement(finding),
    selector: finding.selector,
    anchor: findingAnchor(finding),
  }));
  const probe: RuleProbe =
    findings[0]?.probe ?? (group.kind === "axe-rule" ? "axe" : group.kind === "reflow-rule" ? "reflow" : "keyboard");
  return {
    kind: "rule",
    probe,
    id: group.id,
    level: group.level,
    criteria: group.criteria,
    count: group.count,
    rule: rule.rule,
    description: rule.description,
    helpUrl: rule.helpUrl,
    headline: `${rule.description} (${probeLabel(probe)} rule ${rule.rule})`,
    members,
    affected: elementCounts(findings),
  };
}

function memberFinding<T extends ContrastFinding | RuleFinding>(list: T[], index: number, groupId: string): T {
  const finding = list[index];
  if (finding === undefined) {
    throw new Error(`Fix group ${groupId} points at finding ${index}, which the report doesn't have.`);
  }
  return finding;
}
