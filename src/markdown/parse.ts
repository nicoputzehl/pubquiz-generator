/**
 * Einfaches Markdown (SPEC §3): Absätze, **fett**, Listen (`- ` / `* ` / `1. `).
 * Bewusst klein und ohne HTML-Ausgabe – das Ergebnis wird als React-Elemente gerendert,
 * damit kein eingeschleustes HTML ausgeführt werden kann.
 */

export type Inline = { text: string; bold: boolean };
export type Line = Inline[];

export type Block =
  | { type: 'paragraph'; lines: Line[] }
  | { type: 'list'; ordered: boolean; items: Line[] };

const UL = /^\s*[-*]\s+(.*)$/;
const OL = /^\s*\d+[.)]\s+(.*)$/;

export function parseInline(text: string): Line {
  const out: Line = [];
  // Wie Markdown: kein Leerzeichen direkt innerhalb der Sterne ("5 ** 3" bleibt Text)
  const re = /\*\*(?=\S)(.+?)(?<=\S)\*\*/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), bold: false });
    out.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), bold: false });
  return out;
}

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: Line[] | null = null;
  let list: { ordered: boolean; items: Line[] } | null = null;

  const flush = () => {
    if (paragraph) blocks.push({ type: 'paragraph', lines: paragraph });
    if (list) blocks.push({ type: 'list', ...list });
    paragraph = null;
    list = null;
  };

  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flush();
      continue;
    }
    const ul = UL.exec(line);
    const ol = ul ? null : OL.exec(line);
    if (ul || ol) {
      const ordered = !!ol;
      if (!list || list.ordered !== ordered) {
        flush();
        list = { ordered, items: [] };
      }
      list.items.push(parseInline((ul ?? ol)![1]));
      continue;
    }
    if (list) flush();
    paragraph ??= [];
    paragraph.push(parseInline(line.trim()));
  }
  flush();
  return blocks;
}

/** Hat der Text sichtbaren Inhalt? Leere Info-Texte erzeugen keinen eigenen Screen. */
export const hasContent = (source: string | null | undefined): source is string => !!source && source.trim().length > 0;
