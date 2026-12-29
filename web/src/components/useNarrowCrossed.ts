"use client";

// Runs something each time the window crosses the width below which the header's links and the
// footer's groups fold behind buttons (a turned phone, zoom). What was sliding shut is inert, and
// the same links show as they are on the wide side, where they never may be.
import { useEffect, useEffectEvent } from "react";

/** The same width as in globals.css. */
const NARROW = "(width < 48rem)";

export function useNarrowCrossed(crossed: () => void): void {
  const onCrossed = useEffectEvent(crossed);
  useEffect(() => {
    const narrow = window.matchMedia(NARROW);
    const change = () => onCrossed();
    narrow.addEventListener("change", change);
    return () => narrow.removeEventListener("change", change);
  }, []);
}
