import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { Markdown } from './Markdown';
import { hasContent, parseInline, parseMarkdown } from './parse';

const plain = (text: string) => ({ text, bold: false });
const bold = (text: string) => ({ text, bold: true });

describe('parseInline', () => {
  it('erkennt **fett**', () => {
    expect(parseInline('Das ist **wichtig** und **sehr**!')).toEqual([
      plain('Das ist '),
      bold('wichtig'),
      plain(' und '),
      bold('sehr'),
      plain('!'),
    ]);
  });

  it('lässt unvollständige Markierungen als Text stehen', () => {
    expect(parseInline('5 ** 3 ist **offen')).toEqual([plain('5 ** 3 ist **offen')]);
  });
});

describe('parseMarkdown', () => {
  it('trennt Absätze an Leerzeilen, Zeilenumbrüche bleiben im Absatz', () => {
    expect(parseMarkdown('Zeile 1\nZeile 2\n\nAbsatz 2')).toEqual([
      { type: 'paragraph', lines: [[plain('Zeile 1')], [plain('Zeile 2')]] },
      { type: 'paragraph', lines: [[plain('Absatz 2')]] },
    ]);
  });

  it('erkennt Listen mit - und * sowie nummerierte Listen', () => {
    expect(parseMarkdown('Regeln:\n- kein Handy\n* **leise** sein\n\n1. Runde\n2. Runde')).toEqual([
      { type: 'paragraph', lines: [[plain('Regeln:')]] },
      { type: 'list', ordered: false, items: [[plain('kein Handy')], [bold('leise'), plain(' sein')]] },
      { type: 'list', ordered: true, items: [[plain('Runde')], [plain('Runde')]] },
    ]);
  });

  it('beendet eine Liste, wenn normaler Text folgt', () => {
    expect(parseMarkdown('- a\nText')).toEqual([
      { type: 'list', ordered: false, items: [[plain('a')]] },
      { type: 'paragraph', lines: [[plain('Text')]] },
    ]);
  });

  it('ergibt für leeren Text keine Blöcke', () => {
    expect(parseMarkdown('  \n\n ')).toEqual([]);
    expect(hasContent('  \n ')).toBe(false);
    expect(hasContent(null)).toBe(false);
    expect(hasContent('x')).toBe(true);
  });
});

describe('<Markdown>', () => {
  it('rendert HTML im Text als Text, nicht als Markup', () => {
    const { container } = render(<Markdown source={'<img src=x onerror=alert(1)> **fett**'} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(container.querySelector('strong')?.textContent).toBe('fett');
  });

  it('rendert Listen und Zeilenumbrüche', () => {
    const { container } = render(<Markdown source={'a\nb\n\n- x\n- y'} />);
    expect(container.querySelectorAll('br')).toHaveLength(1);
    expect([...container.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['x', 'y']);
  });
});
