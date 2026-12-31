import React from 'react';
import { splitHighlightSegments } from '../../domain/glossaryModel';

const DEFAULT_HIGHLIGHT_CLASS =
  'bg-amber-200/90 dark:bg-amber-400/35 text-slate-950 dark:text-amber-100 rounded px-0.5 font-semibold';

/**
 * Render `text` with matching words from `query` wrapped in `<mark>`.
 */
export function HighlightText({ text = '', query = '', highlightClassName = DEFAULT_HIGHLIGHT_CLASS }) {
  const segments = splitHighlightSegments(text, query);
  if (segments.length === 1 && !segments[0].match) {
    return segments[0].text;
  }

  return segments.map((seg, idx) =>
    seg.match ? (
      <mark key={idx} className={highlightClassName}>
        {seg.text}
      </mark>
    ) : (
      <React.Fragment key={idx}>{seg.text}</React.Fragment>
    )
  );
}
