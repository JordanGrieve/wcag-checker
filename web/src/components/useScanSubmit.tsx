"use client";

// Starting a hosted scan: POST the address with the bot check's token (lib/scan-api.ts,
// useBotCheck.tsx), then go to its progress page (or, for several pages, the check's). Used
// by the landing page's scan box and by "Scan again" after a scan fails. A refusal stays on the
// page, as a problem the caller shows next to its control.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { checkHref, permalinkHref, scanHref } from "@/lib/links";
import { addressToScan, submitScan, type EarlierScan, type SubmitResult } from "@/lib/scan-api";
import {
  BOT_CHECK_FAILED,
  INVALID_PAGES,
  SCAN_NEEDS_TICK,
  SCAN_NOT_STARTED_UNAVAILABLE,
  SCAN_STARTING,
  SCAN_UNREACHABLE,
  earlierScanText,
  rateLimitedText,
  refusedText,
} from "@/lib/words";
import { SiteLink } from "./ui/SiteLink";
import type { BotCheck, BotCheckSlot } from "./useBotCheck";

export type ScanProblem =
  | { kind: "empty" }
  | { kind: "refused"; text: string }
  | { kind: "rate-limited"; text: string }
  | { kind: "bot-check"; text: string }
  /** The number of pages asked for was refused: not the address's fault, so the box isn't marked. */
  | { kind: "invalid-pages"; text: string }
  /** Nothing is wrong, but no scan started: the address was scanned in the last hour. */
  | { kind: "earlier"; what: "scan" | "check"; href: string; shown: boolean; earlier: EarlierScan }
  | { kind: "unreachable" }
  | { kind: "unavailable" }
  | { kind: "unexpected"; status: number };

/** What a scan is asked to do: the address as typed, and how many pages of its site to check. */
export interface AskedFor {
  typed: string;
  /** Above 1 asks for a check of that many pages, which has its own page (/check/). */
  pages: number;
}

/** What to say about an answer that started no scan (`shownId` as useScanSubmit's). */
function problemFrom(result: Exclude<SubmitResult, { kind: "started" }>, shownId: string | null): ScanProblem {
  switch (result.kind) {
    case "earlier":
      return {
        kind: "earlier",
        what: result.check === null ? "scan" : "check",
        href: result.check === null ? permalinkHref(result.id) : checkHref(result.check),
        shown: result.check === null && result.id === shownId,
        earlier: result.earlier,
      };
    case "refused":
      return { kind: "refused", text: result.message ?? refusedText(result.code) };
    case "rate-limited":
      return { kind: "rate-limited", text: rateLimitedText(result.retryAfterSeconds, result.limit) };
    case "bot-check":
      return { kind: "bot-check", text: result.message ?? BOT_CHECK_FAILED };
    case "invalid-pages":
      return { kind: "invalid-pages", text: result.message ?? INVALID_PAGES };
    default:
      return result;
  }
}

/** True for problems with the address itself, which the person fixes in the box. */
export function isAddressProblem(problem: ScanProblem | null): boolean {
  return problem?.kind === "empty" || problem?.kind === "refused";
}

/**
 * `botCheck` gives each scan its Turnstile token, and is reset after every answer (tokens work once).
 * `shownId` is the scan whose report the button is on, so being given that scan again is said
 * there rather than opening the page the person is already on.
 */
export function useScanSubmit(api: string, botCheck: BotCheck, shownId: string | null = null) {
  const router = useRouter();
  const [problem, setProblem] = useState<ScanProblem | null>(null);
  const [asking, setAsking] = useState(false);
  // The scan has started and its page is on its way, which on a slow connection takes seconds.
  const [onItsWay, startOpening] = useTransition();
  // A page the router has to load in full never tells it that it opened. The browser may keep this
  // one as it was and bring it back with Back: nothing is on its way then.
  const [cameBack, setCameBack] = useState(false);
  useEffect(() => {
    const shown = (event: PageTransitionEvent) => {
      if (event.persisted) setCameBack(true);
    };
    window.addEventListener("pageshow", shown);
    return () => window.removeEventListener("pageshow", shown);
  }, []);
  const opening = onItsWay && !cameBack;
  // Counts the answers, so the same problem twice is still announced twice (see ScanProblemText).
  const [answers, setAnswers] = useState(0);
  // The scan being sent, dropped when the person leaves the page: they've gone to do something
  // else, and an answer coming late would take them away from it to the scan's own page.
  const sending = useRef<AbortController | null>(null);
  useEffect(() => () => sending.current?.abort(), []);

  /**
   * `read` says what is asked for. It is read again once the bot check has answered, which can
   * take as long as somebody takes to tick its box: what the form says then is what is scanned.
   */
  async function start(read: () => AskedFor): Promise<ScanProblem | null> {
    if (sending.current !== null || opening) return null;
    if (addressToScan(read().typed) === null) return tell({ kind: "empty" });
    const request = new AbortController();
    sending.current = request;
    setAsking(true);
    setProblem(null);
    const token = await botCheck.token();
    if (request.signal.aborted) return null;
    const { typed, pages } = read();
    const url = addressToScan(typed);
    const result = url === null ? null : await submitScan(api, url, fetch, token, pages, request.signal);
    if (request.signal.aborted) return null;
    sending.current = null;
    setAsking(false);
    // Emptied meanwhile. Nothing was sent, so the token is still good for the next scan.
    if (result === null) return tell({ kind: "empty" });
    botCheck.reset();
    if (result.kind !== "started") return tell(problemFrom(result, shownId));
    setCameBack(false);
    startOpening(() => {
      // A service that started no check (one from before checks) still scans the first page.
      router.push(result.check === null ? scanHref(result.id) : checkHref(result.check));
    });
    return null;
  }

  function tell(next: ScanProblem): ScanProblem {
    setProblem(next);
    setAnswers((n) => n + 1);
    return next;
  }

  return { start, problem, asking, busy: asking || opening, answers };
}

/**
 * Under a scan button: Cloudflare's bot check (empty unless Cloudflare needs a box ticked,
 * lib/turnstile.ts), then the alert saying why the scan didn't start. The alert is always in the
 * page, so screen readers know it before it speaks; `answers` makes the same problem twice a new
 * paragraph, so it is announced again. Point the control's aria-describedby at `id` when there
 * is a problem.
 */
export function ScanProblemAlert({
  id,
  problem,
  answers,
  asking,
  busy,
  botSlot,
  botAsks,
}: {
  id: string;
  problem: ScanProblem | null;
  answers: number;
  /** A scan is being asked for, so a box Cloudflare shows has to be ticked for it. */
  asking: boolean;
  /** That, or its page is on its way: said once, as the button's own change isn't. */
  busy: boolean;
  botSlot: BotCheckSlot;
  /** Cloudflare is showing its checkbox: for this scan, or already for the next. */
  botAsks: boolean;
}) {
  return (
    <>
      <p role="status" className="visually-hidden">
        {botAsks && asking ? SCAN_NEEDS_TICK : busy ? SCAN_STARTING : ""}
      </p>
      <div ref={botSlot} className="bot-check" />
      <div role="alert" id={id} className={alertClass(problem)}>
        {problem !== null && (
          <p key={answers}>
            <ScanProblemText problem={problem} />
          </p>
        )}
      </div>
    </>
  );
}

/** An earlier scan given again is news, not a fault, so it isn't in the problem's colours. */
function alertClass(problem: ScanProblem | null): string | undefined {
  if (problem === null) return undefined;
  return problem.kind === "earlier" ? "unavailable scan-problem" : "problem scan-problem";
}

/** What went wrong, in words, with somewhere to go when the scanner can't be reached. */
export function ScanProblemText({ problem }: { problem: ScanProblem }) {
  switch (problem.kind) {
    case "empty":
      return <>Enter the address of the page to scan.</>;
    case "refused":
    case "rate-limited":
    case "bot-check":
    case "invalid-pages":
      return <>{problem.text}</>;
    case "earlier": {
      const { before, link, after } = earlierScanText(problem.earlier, problem.what, problem.shown);
      return (
        <>
          {before}
          {link !== null && (
            <>
              {" "}
              <SiteLink href={problem.href}>{link}</SiteLink>
              {after}
            </>
          )}
        </>
      );
    }
    case "unreachable":
      return <>The scan didn&rsquo;t start. {SCAN_UNREACHABLE}</>;
    case "unavailable":
      return <>{SCAN_NOT_STARTED_UNAVAILABLE}</>;
    case "unexpected":
      return (
        <>
          The scanner gave an answer WCAG Checker couldn&rsquo;t read (HTTP {problem.status}), so the scan didn&rsquo;t
          start. Try again in a few minutes.
        </>
      );
  }
}
