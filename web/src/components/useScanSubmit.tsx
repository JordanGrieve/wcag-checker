"use client";

// Starting a hosted scan: POST the address with the bot check's token (lib/scan-api.ts,
// useBotCheck.tsx), then go to its progress page (or, for several pages, the check's). Used
// by the landing page's scan box and by "Scan again" after a scan fails. A refusal stays on the
// page, as a problem the caller shows next to its control.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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
  const [busy, setBusy] = useState(false);
  // Counts the answers, so the same problem twice is still announced twice (see ScanProblemText).
  const [answers, setAnswers] = useState(0);
  // The scan being sent, dropped when the person leaves the page: they've gone to do something
  // else, and an answer coming late would take them away from it to the scan's own page.
  const sending = useRef<AbortController | null>(null);
  useEffect(() => () => sending.current?.abort(), []);

  /** `pages` above 1 asks for a check of that many pages of the site, which has its own page (/check/). */
  async function start(typed: string, pages = 1): Promise<ScanProblem | null> {
    if (sending.current !== null) return null;
    const url = addressToScan(typed);
    let next: ScanProblem | null = null;
    if (url === null) {
      next = { kind: "empty" };
    } else {
      const request = new AbortController();
      sending.current = request;
      setBusy(true);
      setProblem(null);
      const token = await botCheck.token();
      if (request.signal.aborted) return null;
      const result = await submitScan(api, url, fetch, token, pages, request.signal);
      if (request.signal.aborted) return null;
      botCheck.reset();
      sending.current = null;
      setBusy(false);
      if (result.kind === "started") {
        // A service that started no check (one from before checks) still scans the first page.
        router.push(result.check === null ? scanHref(result.id) : checkHref(result.check));
        return null;
      }
      next = problemFrom(result, shownId);
    }
    setProblem(next);
    setAnswers((n) => n + 1);
    return next;
  }

  return { start, problem, busy, answers };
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
  busy,
  botSlot,
  botAsks,
}: {
  id: string;
  problem: ScanProblem | null;
  answers: number;
  /** A scan is being sent: said once, as the button's own change isn't. */
  busy: boolean;
  botSlot: BotCheckSlot;
  /** Cloudflare is showing its checkbox, which has to be ticked. */
  botAsks: boolean;
}) {
  return (
    <>
      <p role="status" className="visually-hidden">
        {botAsks && busy ? SCAN_NEEDS_TICK : busy ? SCAN_STARTING : ""}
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
