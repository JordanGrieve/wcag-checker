"use client";

import { useEffect, useState } from "react";
import { copyText } from "@/lib/clipboard";
import { Button, type ButtonSize, type ButtonVariant } from "./ui/Button";

/** How long the button shows "Copied" before it reads its label again. */
export const COPIED_FOR_MS = 3000;

type CopyState = "idle" | "copied" | "failed";

/**
 * Copies `text` and shows so on the button itself, which keeps its width: an accent outline and
 * "Copied" for a few seconds, with a hidden status that says it to screen readers. Only a failure
 * is written out beside it.
 */
export function CopyButton({
  text,
  label,
  context,
  said = "Copied.",
  failed = "Couldn't copy: select the text and copy it by hand.",
  size,
  variant,
  onResult,
}: {
  /** What to copy, or how to read it at the moment of the click. */
  text: string | (() => string);
  label: string;
  /** Added to the name screen readers hear, after the visible words (WCAG 2.5.3): which item it is for. */
  context?: string;
  /** What the hidden status says once copied. */
  said?: string;
  /** What is written beside the button if the copy fails. */
  failed?: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
  /** Told whether each copy worked, by a parent that says so itself: nothing is said here then. */
  onResult?: (copied: boolean) => void;
}) {
  const [state, setState] = useState<CopyState>("idle");
  const [shown, setShown] = useState(0);
  const [width, setWidth] = useState(0);
  const copied = state === "copied" && shown > 0;
  const words = copied ? "Copied" : label;
  useEffect(() => {
    if (shown === 0) return;
    const timer = window.setTimeout(() => setShown(0), COPIED_FOR_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);

  async function copy() {
    // Empty the status first, so a second copy puts "Copied." in again and is announced again
    // (a live region speaks when its text changes, not when it is set to the same words).
    setState("idle");
    const worked = await copyText(typeof text === "string" ? text : text());
    setState(worked ? "copied" : "failed");
    setShown((n) => n + 1);
    onResult?.(worked);
  }

  return (
    <span className="copy">
      {/* The name follows the visible words, "Copied" included (WCAG 2.5.3, level A: a voice user
          says what they see). The status below says it too, because a name change on the focused
          button isn't announced by every screen reader; so some say it twice. That is the price
          of keeping "Copied" on the button (Jordan's choice, PR #70) without failing 2.5.3: the
          December 2026 audit's "said twice" fix kept the name "Copy …" and failed it. */}
      <Button
        size={size}
        variant={variant}
        className={copied ? "button-copied" : undefined}
        // As wide as it was with its label, so nothing beside it moves.
        style={copied ? { minWidth: width } : undefined}
        aria-label={context === undefined ? undefined : `${words}, ${context}`}
        onClick={(event) => {
          setWidth(event.currentTarget.getBoundingClientRect().width);
          void copy();
        }}
      >
        {words}
      </Button>
      {onResult === undefined && (
        <span role="status" className={state === "failed" ? "copy-failed" : "visually-hidden"}>
          {state === "failed" ? failed : copied ? said : ""}
        </span>
      )}
    </span>
  );
}

/** Copies the address of this view (the tab, filters and open finding are in it), for sharing. */
export function CopyLinkButton() {
  return (
    <CopyButton
      text={() => window.location.href}
      label="Copy link"
      said="Link copied."
      failed="Couldn't copy: select the address bar and copy it by hand."
    />
  );
}
