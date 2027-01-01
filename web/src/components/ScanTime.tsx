// When a page was scanned, in words, and as HTML's <time> writes it for software: at most three
// digits of a second, where the engine gives up to nine.
import { formatScanDate } from "@/lib/words";

export function ScanTime({ at }: { at: string }) {
  const date = new Date(at);
  const words = formatScanDate(at);
  return Number.isNaN(date.getTime()) ? words : <time dateTime={date.toISOString()}>{words}</time>;
}
