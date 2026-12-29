// What the site's abbreviations and unusual words mean (WCAG 3.1.3 and 3.1.4, AAA). A new one used
// anywhere is added here: tests/abbreviations.ts looks for any that isn't, on every page and in
// Probe's own words about the rules and WCAG (content/).

interface Word {
  word: string;
  means: string;
}

const STANDARD: Word[] = [
  {
    word: "WCAG",
    means:
      "The Web Content Accessibility Guidelines: the international standard for making web pages usable by disabled people. This site uses version 2.2.",
  },
  {
    word: "A, AA and AAA",
    means:
      "How much a WCAG rule asks. A is the least, AA is what most laws ask for, and AAA is the most. Each level includes the ones before it.",
  },
  {
    word: "Criterion",
    means: "One rule in WCAG, with a number: 1.4.3 is the one about contrast at AA. Two or more are criteria.",
  },
  { word: "W3C", means: "The World Wide Web Consortium, which publishes WCAG." },
];

const REPORT: Word[] = [
  {
    word: "Contrast ratio",
    means:
      "How far apart two colours are in lightness, from 1:1 (the same) to 21:1 (black on white). Most text needs 4.5:1 at AA and 7:1 at AAA.",
  },
  {
    word: "Failed",
    means: "Measured, and below what a WCAG criterion asks for.",
  },
  {
    word: "Needs a human",
    means: "Found by the scan, but a person has to decide whether it is a problem.",
  },
  {
    word: "Reflow",
    means:
      "A page rearranging itself to fit a narrow screen, so nobody has to scroll sideways to read it. WCAG tests it at 320 pixels wide.",
  },
  {
    word: "Focus",
    means:
      "Where the keyboard is on a page. Pressing Tab moves it, and the link or button that has it should look different.",
  },
  { word: "axe-core", means: "A free set of accessibility rules, made by Deque, that a scan runs as well as its own." },
];

const PAGE: Word[] = [
  {
    word: "Screen reader",
    means:
      "Software that reads a page aloud or sends it to a braille display, such as VoiceOver, NVDA (NonVisual Desktop Access) or JAWS (Job Access With Speech).",
  },
  {
    word: "Alt text",
    means: "The words that stand in for a picture when someone can’t see it. Short for text alternative.",
  },
  {
    word: "Landmark",
    means:
      "A part of a page marked by what it is for, such as its header, menu or main content, so people can jump to it.",
  },
  {
    word: "Overlay",
    means: "A script added to a finished site that tries to repair its accessibility problems as each page loads.",
  },
  { word: "HTML", means: "HyperText Markup Language: the code that says what is on a page." },
  { word: "CSS", means: "Cascading Style Sheets: the code that says how a page looks." },
  {
    word: "ARIA",
    means:
      "Accessible Rich Internet Applications: extra code in a page’s HTML that tells a screen reader what something is and how it stands, such as a menu that is closed.",
  },
  {
    word: "ID",
    means: "Short for identifier: a name in a page’s HTML for one part of it, so that other code can point to it.",
  },
  { word: "SVG", means: "Scalable Vector Graphics: pictures made of shapes, often used for icons and logos." },
  {
    word: "Markdown",
    means: "Plain text with simple marks for headings and lists, which coding tools read well.",
  },
  { word: "URL", means: "Uniform Resource Locator: a page’s web address." },
  {
    word: "IP address",
    means: "Internet Protocol address: the number that identifies a device or a network on the internet.",
  },
  {
    word: "HTTP",
    means:
      "HyperText Transfer Protocol: how a browser asks a site for a page. Each answer has a number: 404 means there is no such page.",
  },
  {
    word: "PDF",
    means: "Portable Document Format: a file that keeps a page’s layout, to read, print or send.",
  },
  {
    word: "UTC",
    means: "Coordinated Universal Time: the time zone a report’s date is in. It is the UK’s winter time.",
  },
  { word: "UK and US", means: "The United Kingdom and the United States of America." },
];

/** Every abbreviation and unusual word the site uses, as the words page (app/words) lists them. */
export const GLOSSARY = [
  { id: "standard", title: "The standard", words: STANDARD },
  { id: "report", title: "In a report", words: REPORT },
  { id: "page", title: "About web pages", words: PAGE },
] as const;
