import { Fragment, useMemo } from 'react';
import { parseMarkdown, type Line } from './parse';

function renderLine(line: Line) {
  return line.map((part, i) => (part.bold ? <strong key={i}>{part.text}</strong> : <Fragment key={i}>{part.text}</Fragment>));
}

export function Markdown({ source, className }: { source: string; className?: string }) {
  const blocks = useMemo(() => parseMarkdown(source), [source]);
  return (
    <div className={className}>
      {blocks.map((b, i) => {
        if (b.type === 'paragraph')
          return (
            <p key={i}>
              {b.lines.map((l, j) => (
                <Fragment key={j}>
                  {j > 0 && <br />}
                  {renderLine(l)}
                </Fragment>
              ))}
            </p>
          );
        const Tag = b.ordered ? 'ol' : 'ul';
        return (
          <Tag key={i}>
            {b.items.map((item, j) => (
              <li key={j}>{renderLine(item)}</li>
            ))}
          </Tag>
        );
      })}
    </div>
  );
}
