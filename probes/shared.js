/*
 * Helpers every probe shares, so no probe keeps a copy of its own that can drift.
 *
 * Runs inside the scanned page, in Probe's own world, like the probes: ProbeScripts.installer
 * runs this file in the same script that installs a probe, and passes what it returns to the
 * probe's function as its one argument. The file is a single function expression that returns
 * the helpers:
 *
 *   selectorFor(element)  A selector that matches exactly this element: the nearest unique id,
 *                         then a child path. Inside a shadow root, as axe writes it: the host's
 *                         selector, " >>> ", then the path inside the shadow root.
 *   startOf(text, length) The text's first characters, no more than that many: never half an emoji.
 *   cut(text, length)     The same, with an ellipsis when that isn't all: 300 unless it's told.
 *   htmlOf(element)       The element's outerHTML, cut.
 *   isShown(element)      Drawn on the page, and not hidden from assistive technology.
 *
 * Their self-test is probes/selftest/shared.html (SharedHelpersTest).
 */
() => {
  'use strict';

  /** Longest HTML (or name, or other text) kept per element: the selector identifies it, this only helps a person read it. */
  const SAMPLE_LENGTH = 300;
  /**
   * The longest id and element name a selector uses; a longer one is named by its place. They are
   * repeated in the selector of everything inside them, so without this a page could make its own
   * report as heavy as it liked.
   */
  const MAX_ID_LENGTH = 200;
  const MAX_NAME_LENGTH = 100;

  function isUsableId(id) {
    return id !== '' && id.length <= MAX_ID_LENGTH && document.querySelectorAll('#' + CSS.escape(id)).length === 1;
  }

  /** The element's own step in a path: its name, and its place when its parent has more like it. */
  function stepFor(node) {
    // parentNode, not parentElement: at the top of a shadow root the parent is the root itself.
    // None at all, at the top of what the page has taken out of itself since a probe saw it.
    const siblings = Array.from(node.parentNode?.children ?? [node]);
    if (node.localName.length > MAX_NAME_LENGTH) {
      return '*:nth-child(' + (siblings.indexOf(node) + 1) + ')';
    }
    // Escaped, as a name can hold CSS punctuation: Word's <o:p> is in many pages.
    const name = CSS.escape(node.localName);
    const sameTag = siblings.filter((c) => c.localName === node.localName);
    return sameTag.length > 1 ? name + ':nth-of-type(' + (sameTag.indexOf(node) + 1) + ')' : name;
  }

  function selectorFor(element) {
    const root = element.getRootNode();
    if (root instanceof ShadowRoot) {
      // As axe writes it: the host, then the element inside its shadow root. Not drawable on the screenshot.
      return selectorFor(root.host) + ' >>> ' + pathInside(element, root);
    }
    return pathInside(element, document);
  }

  /** The path to the element from the root element of its document or shadow root. */
  function pathInside(element, root) {
    const parts = [];
    let node = element;
    while (node && node !== document.documentElement && node !== root) {
      if (root === document && isUsableId(node.id)) {
        parts.unshift('#' + CSS.escape(node.id));
        return parts.join(' > ');
      }
      parts.unshift(stepFor(node));
      node = node.parentElement;
    }
    if (root === document) {
      parts.unshift('html');
    }
    return parts.join(' > ');
  }

  /**
   * An emoji is two characters to JavaScript (a surrogate pair). A cut between them leaves the
   * first alone, which is no character at all: written out, it becomes a "?".
   */
  function startOf(text, length) {
    return text.slice(0, length).replace(/[\uD800-\uDBFF]$/, '');
  }

  function cut(text, length = SAMPLE_LENGTH) {
    return text.length > length ? startOf(text, length) + '…' : text;
  }

  function htmlOf(element) {
    return cut(element.outerHTML);
  }

  function isShown(element) {
    if (element.closest('[aria-hidden="true"], [hidden], [inert]')) {
      return false;
    }
    const style = getComputedStyle(element);
    return style.visibility !== 'hidden' && element.getClientRects().length > 0;
  }

  return { selectorFor, startOf, cut, htmlOf, isShown };
};
