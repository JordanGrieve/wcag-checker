// The address to write to, as a link: the privacy page's and the accessibility statement's.
import { PRIVACY_CONTACT } from "@/lib/privacy";

export function ContactEmail() {
  return <a href={`mailto:${PRIVACY_CONTACT}`}>{PRIVACY_CONTACT}</a>;
}
