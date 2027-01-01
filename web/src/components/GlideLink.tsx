"use client";

// The landing page's closing "Scan a page": scrolls smoothly back up to the top of the page, where
// the scan box is, rather than jumping there. The browser still follows the link itself, so the
// address, the Back button and the keyboard (on the scan box, 2.4.3) work as for any link to a
// place. This only marks <html> data-glide as it does, and globals.css ("Glide") makes that one
// scroll smooth and sets where it stops. Without JavaScript the link jumps.
import type { ReactNode } from "react";
import { ButtonLink } from "./ui/Button";

/** How long (ms) the mark stays: until the browser has started the scroll, which then runs on without it. */
const MARKED_MS = 1000;

let unmark: number | undefined;

function glide() {
  const root = document.documentElement;
  root.setAttribute("data-glide", "");
  window.clearTimeout(unmark);
  unmark = window.setTimeout(() => root.removeAttribute("data-glide"), MARKED_MS);
}

export function GlideLink({ children }: { children: ReactNode }) {
  return (
    <ButtonLink size="large" href="#scan-url" onClick={glide}>
      {children}
    </ButtonLink>
  );
}
