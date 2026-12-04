'use client';

import { m } from 'motion/react';
import type { ReactNode } from 'react';

/**
 * Every route change mounts a fresh template, so each view enters with the same short rise and
 * fade. Only opacity and transform animate; motion clears the transform once it settles, so
 * sticky and fixed children inside the view keep their normal containing block.
 */
export default function Template({ children }: { children: ReactNode }) {
  return (
    <m.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
    >
      {children}
    </m.div>
  );
}
