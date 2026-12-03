/*
 * Damped springs for the stress lattice, integrated on the CPU and handed to the GPU as one
 * displacement uniform per frame. Every spring is interruptible: a new target or kick starts from
 * the current position and velocity. A bank reports whether anything is still moving, which is
 * what decides whether the demand frameloop asks for another frame.
 */

export interface SpringSpec {
  stiffness: number;
  damping: number;
  /** Settled once every entry is this close to its target... */
  restDelta: number;
  /** ...and slower than this. */
  restSpeed: number;
}

/** Mass-1 spring with damping ratio `zeta` whose 2% band is reached after `settleSeconds`. */
export function springFor(zeta: number, settleSeconds: number, rest: Pick<SpringSpec, 'restDelta' | 'restSpeed'>): SpringSpec {
  const omega = 4 / (zeta * settleSeconds);
  return { stiffness: omega * omega, damping: 2 * zeta * omega, ...rest };
}

/**
 * Lattice data strain: damping ratio 0.6, settling in about 480ms. 0.004 lattice units is about
 * half a pixel at the largest lattice, so the last frame's snap to target is invisible.
 */
export const STRAIN_SPRING: SpringSpec = springFor(0.6, 0.48, { restDelta: 0.004, restSpeed: 0.05 });

/** Node hover and click impulse: a scale pulse that is visibly still well inside 240ms. */
export const PULSE_SPRING: SpringSpec = springFor(0.6, 0.175, { restDelta: 0.005, restSpeed: 0.25 });

/**
 * `spring-tilt`: critically damped, settling in about 240ms (the 2% band of a critically damped
 * spring is reached at omega x t = 5.83). It stops invalidating once its angular velocity drops
 * below 0.001 rad/s.
 */
const TILT_OMEGA = 5.83 / 0.24;
export const TILT_SPRING: SpringSpec = {
  stiffness: TILT_OMEGA * TILT_OMEGA,
  damping: 2 * TILT_OMEGA,
  restDelta: 1e-4,
  restSpeed: 0.001,
};

export const TILT_MAX_YAW = (4 * Math.PI) / 180;
export const TILT_MAX_PITCH = (2.5 * Math.PI) / 180;

/** Scale pulse kick: peaks near +0.34 (34% larger) about 30ms after the pointer arrives. */
export const PULSE_KICK = 26;

/** Integration step. Semi-implicit Euler is stable here while omega x h stays far below 2. */
const STEP = 1 / 480;
/** A demand frameloop wakes after arbitrary idle time; never integrate more than this per frame. */
export const MAX_FRAME_DT = 1 / 30;

export interface SpringBank {
  readonly spec: SpringSpec;
  readonly x: Float64Array;
  readonly v: Float64Array;
  readonly target: Float64Array;
  moving: boolean;
}

export function createBank(size: number, spec: SpringSpec): SpringBank {
  return { spec, x: new Float64Array(size), v: new Float64Array(size), target: new Float64Array(size), moving: false };
}

/** Sets a target. Returns true when it changed. */
export function setTarget(bank: SpringBank, i: number, value: number): boolean {
  if (bank.target[i] === value) return false;
  bank.target[i] = value;
  bank.moving = true;
  return true;
}

/** Adds velocity, as an impulse would. */
export function kick(bank: SpringBank, i: number, dv: number): void {
  bank.v[i] = bank.v[i]! + dv;
  bank.moving = true;
}

/** Jumps every entry to its target at rest: for seeks while off screen and the first pose. */
export function snap(bank: SpringBank): void {
  bank.x.set(bank.target);
  bank.v.fill(0);
  bank.moving = false;
}

/**
 * Advances the bank by `dt` seconds. Entries that come to rest are snapped exactly onto their
 * targets. Returns whether anything is still moving.
 */
export function stepBank(bank: SpringBank, dt: number): boolean {
  if (!bank.moving) return false;
  const { stiffness, damping, restDelta, restSpeed } = bank.spec;
  const { x, v, target } = bank;
  const span = Math.min(Math.max(dt, 0), MAX_FRAME_DT);
  const steps = Math.max(1, Math.ceil(span / STEP));
  const h = span / steps;
  let moving = false;
  for (let i = 0; i < x.length; i += 1) {
    let xi = x[i]!;
    let vi = v[i]!;
    const ti = target[i]!;
    if (vi === 0 && xi === ti) continue;
    for (let s = 0; s < steps; s += 1) {
      vi += (-stiffness * (xi - ti) - damping * vi) * h;
      xi += vi * h;
    }
    if (Math.abs(xi - ti) < restDelta && Math.abs(vi) < restSpeed) {
      xi = ti;
      vi = 0;
    } else {
      moving = true;
    }
    x[i] = xi;
    v[i] = vi;
  }
  bank.moving = moving;
  return moving;
}
