/*
 * Alt text probe: every picture shown on the page, with its alt text and the text around it.
 *
 * Runs inside the scanned page. The file is a single function expression that returns this
 * probe's API:
 *
 *   read()   Each <img> and <input type="image"> that is drawn and not hidden from assistive
 *            technology, in document order: its alt attribute (null when there is none), its
 *            size on screen, its link's or button's text (without the picture), its figure's
 *            caption, and the text right beside it. Java (audit.AltAudit) decides what to raise.
 *
 * selectorFor, startOf, htmlOf and isShown are probes/shared.js's, passed in as `shared`.
 */
(shared) => {
  'use strict';

  const { selectorFor, startOf, htmlOf, isShown } = shared;
  const TEXT_SAMPLE_LENGTH = 300;
  /** The most pictures one read describes. */
  const MAX_IMAGES = 300;

  function flat(text) {
    return startOf((text || '').replace(/\s+/g, ' ').trim(), TEXT_SAMPLE_LENGTH);
  }

  /** The first text met beside the picture, after it and then before it, within its parent. */
  function besideText(element) {
    for (const step of ['nextSibling', 'previousSibling']) {
      for (let node = element[step]; node; node = node[step]) {
        const text = flat(
          node.nodeType === Node.TEXT_NODE ? node.data : node.nodeType === Node.ELEMENT_NODE ? node.innerText : '',
        );
        if (text !== '') {
          return text;
        }
      }
    }
    return '';
  }

  function read() {
    const images = [];
    for (const element of document.querySelectorAll('img, input[type="image"]')) {
      if (images.length >= MAX_IMAGES) {
        break;
      }
      if (!isShown(element)) {
        continue;
      }
      const box = element.getBoundingClientRect();
      const control = element.closest('a[href], button');
      const figure = element.closest('figure');
      const caption = figure ? figure.querySelector('figcaption') : null;
      images.push({
        selector: selectorFor(element),
        html: htmlOf(element),
        alt: element.getAttribute('alt'),
        width: Math.round(box.width),
        height: Math.round(box.height),
        linkText: control ? flat(control.innerText) : '',
        caption: caption ? flat(caption.innerText) : '',
        besideText: control ? '' : besideText(element),
      });
    }
    return { images };
  }

  return { read };
};
