// The page that explains a rule: axe-core's own, or W3C's for the criterion. The address comes
// from the report, so it is a link only when it is a web address (ENGINEERING.md §8).
import { isWebAddress } from "@/lib/overview";
import { ruleHelpLinkText, type RuleProbe } from "@/lib/words";

export function RuleHelpLink({ probe, rule, helpUrl }: { probe: RuleProbe; rule: string; helpUrl: string }) {
  const words = ruleHelpLinkText(probe, rule, helpUrl);
  if (!isWebAddress(helpUrl)) return words;
  return (
    <a href={helpUrl} className="target-link">
      {words}
    </a>
  );
}
