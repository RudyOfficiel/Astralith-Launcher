import type { ReactNode } from "react";

/** Met en forme le gras (`**texte**`) et le code (`` `texte` ``) d'une ligne. */
function renderInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /\*\*(.+?)\*\*|`(.+?)`/g;
  let lastIndex = 0;
  let key = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index));
    if (match[1] !== undefined) {
      parts.push(
        <strong key={key++} className="font-semibold text-white">
          {match[1]}
        </strong>,
      );
    } else {
      parts.push(
        <code
          key={key++}
          className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[0.92em] text-ember-200"
        >
          {match[2]}
        </code>,
      );
    }
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts;
}

/** Affiche les notes de version Markdown simples publiées sur GitHub. */
export function ReleaseNotes({ notes }: { notes: string }) {
  const lines = notes.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  let paragraph: string[] = [];

  const flushBullets = () => {
    if (bullets.length === 0) return;
    blocks.push(
      <ul key={`ul-${blocks.length}`} className="my-2 space-y-1.5">
        {bullets.map((item, index) => (
          <li key={index} className="flex gap-2.5">
            <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-ember-400" />
            <span>{renderInline(item)}</span>
          </li>
        ))}
      </ul>,
    );
    bullets = [];
  };

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    blocks.push(
      <p key={`p-${blocks.length}`} className="my-1.5 leading-relaxed">
        {paragraph.map((line, index) => (
          <span key={index}>
            {index > 0 && <br />}
            {renderInline(line)}
          </span>
        ))}
      </p>,
    );
    paragraph = [];
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) {
      flushBullets();
      flushParagraph();
      blocks.push(
        <h4
          key={`h-${blocks.length}`}
          className="font-display mt-4 mb-1.5 text-[13px] font-semibold tracking-wide text-ember-200 first:mt-0"
        >
          {renderInline(heading[1])}
        </h4>,
      );
      continue;
    }
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    if (bullet) {
      flushParagraph();
      bullets.push(bullet[1]);
      continue;
    }
    if (line.trim() === "") {
      flushBullets();
      flushParagraph();
      continue;
    }
    flushBullets();
    paragraph.push(line);
  }
  flushBullets();
  flushParagraph();

  if (blocks.length === 0) {
    return (
      <p className="text-[13px] text-white/45">
        Aucune note de version publiée pour cette version.
      </p>
    );
  }
  return <div className="text-[13px] text-white/70">{blocks}</div>;
}
