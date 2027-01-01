import type { Metadata } from "next";
import { GLOSSARY } from "@/lib/glossary";
import { SITE_NAME, WORDS_PATH, pageMetadata } from "@/lib/site";

export const metadata: Metadata = pageMetadata({
  path: WORDS_PATH,
  title: "Accessibility words and abbreviations, explained",
  description: `What WCAG, AA and AAA, contrast ratio, alt text, landmark, reflow and the other words in a ${SITE_NAME} report mean, in plain English.`,
});

// Every abbreviation and unusual word the site uses, in one place the footer links to from every
// page (WCAG 3.1.3 and 3.1.4, AAA). A new one used anywhere goes into lib/glossary.ts.
export default function Words() {
  return (
    <article aria-labelledby="words-heading">
      <header className="hero">
        <div className="container">
          <h1 id="words-heading" className="hero-heading" data-lift>
            The words we use, and what they mean
          </h1>
          <p className="band-lead" data-lift>
            Accessibility has a lot of jargon. Here is what the words and abbreviations on this site and in its reports
            stand for.
          </p>
        </div>
      </header>
      {GLOSSARY.map(({ id, title, words }, index) => (
        <section key={id} className={index === 1 ? "band band-soft" : "band"} aria-labelledby={`${id}-heading`}>
          <div className="container split">
            <h2 id={`${id}-heading`} data-lift>
              {title}
            </h2>
            <dl className="ruled words">
              {words.map(({ word, means }) => (
                <div key={word}>
                  <dt>{word}</dt>
                  <dd>{means}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      ))}
    </article>
  );
}
