'use client';

import { m, useSpring, useTransform } from 'motion/react';
import { useEffect } from 'react';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';

interface AnimatedNumberProps {
  value: number;
  /** Formats the in-between values; defaults to a whole number. */
  format?: (value: number) => string;
  className?: string;
}

const SPRING = { stiffness: 260, damping: 32, mass: 0.8 } as const;
const whole = (value: number): string => String(Math.round(value));

/**
 * A number that counts to its new value on a spring. The target is always the real value; only
 * the frames in between are interpolated. Under reduced motion it jumps straight there.
 */
export function AnimatedNumber({ value, format = whole, className }: AnimatedNumberProps) {
  const reduced = usePrefersReducedMotion();
  const spring = useSpring(value, SPRING);
  useEffect(() => {
    if (reduced) spring.jump(value);
    else spring.set(value);
  }, [value, reduced, spring]);
  const text = useTransform(spring, format);
  return <m.span className={className}>{text}</m.span>;
}
