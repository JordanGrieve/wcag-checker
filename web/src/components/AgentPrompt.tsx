"use client";

// "Give this to your agent", at the end of the report: the report as a Markdown prompt for a
// coding agent (lib/agent-prompt.ts), to download as a .md file or copy. Made here in the
// browser from the report on show; nothing is sent anywhere. Screen only: a printout has the
// findings themselves.
import { useId, useMemo, useState } from "react";
import { agentPrompt, agentPromptFileName } from "@/lib/agent-prompt";
import type { Report } from "@/lib/report";
import { CopyButton } from "./CopyButton";
import { Button } from "./ui/Button";

export function AgentPrompt({ report }: { report: Report }) {
  const prompt = useMemo(() => agentPrompt(report), [report]);
  const fileName = agentPromptFileName(report);
  // What the last button pressed did, counted so the same words twice are a new paragraph, said again.
  const [note, setNote] = useState({ count: 0, text: "", failed: false });
  const say = (text: string, failed = false) => setNote(({ count }) => ({ count: count + 1, text, failed }));
  // The prompt is drawn only once asked for: it can run to hundreds of lines.
  const [preview, setPreview] = useState(false);
  const previewId = useId();

  function download() {
    const url = URL.createObjectURL(new Blob([prompt], { type: "text/markdown" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
    // The browser reads the blob after the click returns, so free it a little later.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    say(`Downloaded ${fileName}.`);
  }

  return (
    <section className="band band-deep agent-prompt screen-only" aria-labelledby="agent-prompt-heading">
      <div className="container agent-prompt-columns">
        <div>
          <h2 id="agent-prompt-heading">Give this to your agent</h2>
          <p className="band-lead">
            Every failure and every item that needs a human on this page, as a Markdown prompt for a coding agent such
            as Claude Code, Cursor or Copilot: each element, what was measured and, where WCAG Checker computed one, the
            fix it checked in the page. Save it in your site&rsquo;s repository and ask your agent to work through it,
            or paste it in. It tells the agent to leave what needs a human to you.
          </p>
        </div>
        <div className="agent-prompt-controls">
          {/* Show the prompt is a disclosure button, not a <summary>, so it sits with the other two. */}
          <div className="agent-prompt-buttons">
            <Button size="large" onClick={download}>
              Download {fileName}
            </Button>
            <CopyButton
              text={() => prompt}
              variant="on-deep"
              label="Copy prompt"
              context="for your agent"
              onResult={(copied) =>
                copied
                  ? say("You copied the prompt.")
                  : say("Couldn't copy. Press Show the prompt, select it and copy it by hand.", true)
              }
            />
            <Button
              variant="on-deep"
              className="disclosure"
              aria-expanded={preview}
              aria-controls={previewId}
              onClick={() => setPreview((was) => !was)}
            >
              Show the prompt
            </Button>
          </div>
          <div role="status" className="agent-prompt-status">
            {note.count > 0 && (
              <p key={note.count} className={note.failed ? "copy-failed" : undefined}>
                {note.text}
              </p>
            )}
          </div>
        </div>
        <div id={previewId} className="agent-prompt-preview" hidden={!preview}>
          {preview && <pre className="code-block">{prompt}</pre>}
        </div>
      </div>
    </section>
  );
}
