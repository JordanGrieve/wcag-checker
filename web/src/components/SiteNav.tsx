"use client";

// The site's header links. The link for the page you are on is marked (aria-current="page"),
// in words for a screen reader and, on screen, by a bar under it and bolder text as well as a
// soft ground, so not by colour alone.
//
// On a narrow window the links fold behind a "Menu" button (a disclosure: aria-expanded and
// aria-controls). Open, they fill the window, sliding in from the right (at once with reduced
// motion), and the page behind is inert. The button, still on top, closes it, as do Escape and
// choosing a link (focus goes back to the button for both). Without JavaScript (no data-js on the page,
// app/layout.tsx), the links show as they are, so nothing is out of reach without it.
import { SiteLink } from "./ui/SiteLink";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { EXAMPLE_PATH } from "@/lib/links";
import { OVERLAYS_PATH } from "@/lib/site";
import { Button, ButtonLink } from "./ui/Button";

/** True when `path` is the page at `href` or one under it ("/example/" covers "/example/audit/"). */
export function isCurrent(path: string, href: string): boolean {
  const withSlash = path.endsWith("/") ? path : `${path}/`;
  return withSlash === href || withSlash.startsWith(href);
}

/** Where the links fold behind the Menu button: the same width as in globals.css. */
const NARROW = "(width < 48rem)";

export function SiteNav({ scanOn }: { scanOn: boolean }) {
  const path = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  // Set the first time the button is used: from then on, opening and closing slide, and the links
  // are inert from the moment they start to go: they are drawn until the slide ends, so Tab could
  // go into them, and be lost with them.
  const [animate, setAnimate] = useState(false);
  const [openedOn, setOpenedOn] = useState(path);
  const nav = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // A new page closes the menu (React's pattern for state that follows a prop).
  if (openedOn !== path) {
    setOpenedOn(path);
    setOpen(false);
  }

  // Crossing the menu's breakpoint closes it and forgets the slide: on a wide window the links show
  // in the header, where they must never be inert.
  useEffect(() => {
    const narrow = window.matchMedia(NARROW);
    const crossed = () => {
      setOpen(false);
      setAnimate(false);
    };
    narrow.addEventListener("change", crossed);
    return () => narrow.removeEventListener("change", crossed);
  }, []);

  // Open, the menu covers the window: the page behind it is inert (no focus, no clicks, left
  // out for screen readers) and doesn't scroll.
  useEffect(() => {
    if (!open) return;
    const behind = [
      document.querySelector("main"),
      document.querySelector(".site-footer"),
      document.querySelector(".skip-link"),
    ];
    for (const element of behind) element?.setAttribute("inert", "");
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    // Escape closes it from wherever focus is: in the menu, or on the header's logo link,
    // which stays reachable while it is open.
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("keydown", escape);
    return () => {
      for (const element of behind) element?.removeAttribute("inert");
      root.style.overflow = overflow;
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  // The link chosen goes with the menu, so its focus moves to the button (on a wide window there
  // is no button, and it stays). A link to a place on the page then takes it there.
  const choose = () => {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  };

  const links = [
    { href: EXAMPLE_PATH, label: "Example report" },
    { href: OVERLAYS_PATH, label: "Why not an overlay" },
  ];
  return (
    <nav
      ref={nav}
      aria-label="Site"
      className="site-nav-wrap"
      data-open={open ? "" : undefined}
      data-animate={animate ? "" : undefined}
    >
      <Button
        ref={button}
        className="menu-button"
        aria-expanded={open}
        aria-controls="site-menu"
        onClick={() => {
          setAnimate(true);
          setOpen((was) => !was);
        }}
      >
        <span className="menu-icon" aria-hidden="true" />
        Menu
      </Button>
      <ul className="site-nav" id="site-menu" inert={animate && !open}>
        {links.map((link) => (
          <li key={link.href}>
            <SiteLink
              className="site-nav-link"
              href={link.href}
              aria-current={isCurrent(path, link.href) ? "page" : undefined}
              onClick={choose}
            >
              {link.label}
            </SiteLink>
          </li>
        ))}
        {scanOn && (
          <li className="site-nav-cta">
            <ButtonLink href="/#scan-url" variant="primary" onClick={choose}>
              Scan a page
            </ButtonLink>
          </li>
        )}
      </ul>
    </nav>
  );
}
