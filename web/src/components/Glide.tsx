"use client";

// Every "Scan a page" on the landing page (header, narrow menu, footer and closing band) scrolls
// smoothly up to the top of the page, where the scan box is, rather than jumping there. The browser
// still follows the link itself, so the address, the Back button and the keyboard (on the scan box,
// 2.4.3) work as for any link to a place. This only marks <html> data-glide as one is followed, and
// globals.css ("Glide") makes that scroll smooth and sets where it stops. Without JavaScript the
// link jumps; from another page it opens this one at the scan box. Rendered once, in the layout.
// Renders nothing.
import { useEffect } from "react";
import { jumpsWithinPage } from "./LiftIn";

/** How long (ms) the mark stays: until the browser has started the scroll, which then runs on without it. */
const MARKED_MS = 1000;

export function Glide() {
  useEffect(() => {
    const root = document.documentElement;
    let timer: number | undefined;
    const unmark = () => root.removeAttribute("data-glide");
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.hash !== "#scan-url") return;
      if (!jumpsWithinPage(link.href, window.location.href)) return;
      root.setAttribute("data-glide", "");
      window.clearTimeout(timer);
      timer = window.setTimeout(unmark, MARKED_MS);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.clearTimeout(timer);
      unmark();
    };
  }, []);
  return null;
}
