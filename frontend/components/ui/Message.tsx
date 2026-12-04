import type { ReactNode } from 'react';

/** Renders catalog copy, turning `backtick spans` into inline mono code. */
export function Message({ text }: { text: string }): ReactNode {
  const parts = text.split('`');
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <code key={index} className="type-micro bg-surface-sunken rounded-xs px-1">
        {part}
      </code>
    ) : (
      part
    ),
  );
}
