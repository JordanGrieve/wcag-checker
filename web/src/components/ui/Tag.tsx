// Tags: a WCAG level in a small box, and which list a finding is in, as plain words (globals.css).
// The words always say it, so colour is never the only signal. The only place the .tag and
// .state-tag classes are written (eslint.config.mjs refuses them, and the old .pill, .level-box
// and .rule-tile, anywhere else).
import type { ReactNode } from "react";
import type { DetailFinding } from "@/lib/findings";
import { STATE_LABELS } from "@/lib/words";

/** A WCAG level in a small box; "Level" is said to screen readers before it. */
export function LevelTag({ level, className }: { level: string; className?: string }) {
  return (
    <span className={className === undefined ? "tag" : `tag ${className}`}>
      <span className="visually-hidden">Level </span>
      {level}
    </span>
  );
}

/**
 * Which list a finding is in: "Failed" in the accent, the others in grey. The words are the
 * list's name unless given (the finding detail adds why and the level).
 */
export function StateTag({
  state,
  as: Element = "span",
  children,
}: {
  state: DetailFinding["state"];
  as?: "span" | "p";
  children?: ReactNode;
}) {
  return (
    <Element className={state === "failed" ? "state-tag state-tag-failed" : "state-tag"}>
      {children ?? STATE_LABELS[state]}
    </Element>
  );
}
