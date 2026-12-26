// Copying text, for any browser. The Clipboard API is missing or refused in some places a person
// opens a shared report, such as the browser inside another app (Jordan's phone, December 2026);
// the older copy command still works in most of them.

/** Copies `text`. Resolves to whether it worked; call it from a click, which both ways need. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Missing or refused: both are an answer, not a fault, and the older way may still work.
    return copyBySelecting(text);
  }
}

/** Selects the text in a field out of sight and copies the selection; focus goes back where it was. */
function copyBySelecting(text: string): boolean {
  const before = document.activeElement;
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true; // no keyboard slides up on a phone
  field.className = "copy-source";
  document.body.append(field);
  field.focus({ preventScroll: true });
  field.setSelectionRange(0, text.length);
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    if (before instanceof HTMLElement) before.focus({ preventScroll: true });
  }
}
