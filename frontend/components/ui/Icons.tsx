import type { SVGProps } from 'react';

type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'>;

function Icon({ children, ...props }: IconProps & { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" {...props}>
      {children}
    </svg>
  );
}

export const IconStart = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3 3h2v10H3zM13 3 6 8l7 5z" fill="currentColor" />
  </Icon>
);
export const IconStepBack = (p: IconProps) => (
  <Icon {...p}>
    <path d="M11 3 5 8l6 5z" fill="currentColor" />
  </Icon>
);
export const IconPlay = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 3v10l8-5z" fill="currentColor" />
  </Icon>
);
export const IconPause = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 3h3v10H4zM9 3h3v10H9z" fill="currentColor" />
  </Icon>
);
export const IconStepForward = (p: IconProps) => (
  <Icon {...p}>
    <path d="m5 3 6 5-6 5z" fill="currentColor" />
  </Icon>
);
export const IconChevron = (p: IconProps) => (
  <Icon {...p}>
    <path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.5" />
  </Icon>
);
export const IconMenu = (p: IconProps) => (
  <Icon {...p}>
    <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" strokeWidth="1.5" />
  </Icon>
);

/**
 * The signature mark: a quadrant crash-test target (the photogrammetry marker on test dummies),
 * bone and obsidian quadrants. It is the playhead knob, the header mark, and the element the
 * lattice collapses into.
 */
export function QuadrantMark({ size = 16, ...props }: IconProps & { size?: number }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <circle cx="8" cy="8" r="7.25" className="fill-obsidian-0 stroke-ink-primary" strokeWidth="1.5" />
      <path d="M8 8V.75A7.25 7.25 0 0 0 .75 8zM8 8h7.25A7.25 7.25 0 0 1 8 15.25z" className="fill-ink-primary" />
    </svg>
  );
}
