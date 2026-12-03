'use client';

import { m } from 'motion/react';
import { useId, useState, type ReactNode } from 'react';

/** `spring-press` from design.json: press scale and the switch thumb. */
export const SPRING_PRESS = { type: 'spring', stiffness: 700, damping: 40, mass: 1 } as const;

interface FieldShellProps {
  id: string;
  label: string;
  helper?: ReactNode;
  error?: string | null;
  children: ReactNode;
}

/** Label above, control, helper text below, and the error linked with `aria-describedby`. */
function FieldShell({ id, label, helper, error, children }: FieldShellProps) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="type-body text-ink-primary">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-note`} className="type-caption text-fault-crimson-ink">
          {error}
        </p>
      ) : helper ? (
        <p id={`${id}-note`} className="type-caption text-ink-tertiary">
          {helper}
        </p>
      ) : null}
    </div>
  );
}

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  helper?: ReactNode;
  error?: string | null;
  disabled?: boolean;
  /** Shown under a disabled field. */
  reason?: string;
  className?: string;
}

/**
 * A number input. It keeps what is being typed as a draft, so clearing the field to retype is
 * possible, and reports a value only when the draft is a number.
 */
export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  helper,
  error,
  disabled,
  reason,
  className = '',
}: NumberFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const note = error ?? reason ?? helper;
  return (
    <div className={className}>
      <FieldShell id={id} label={label} helper={disabled ? reason : helper} error={error}>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          className="input"
          value={draft ?? String(value)}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          onChange={(event) => {
            setDraft(event.target.value);
            const next = event.target.valueAsNumber;
            if (Number.isFinite(next)) onChange(next);
          }}
          onBlur={() => setDraft(null)}
        />
      </FieldShell>
    </div>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  helper?: ReactNode;
  error?: string | null;
  placeholder?: string;
}

export function TextField({ label, value, onChange, helper, error, placeholder }: TextFieldProps) {
  const id = useId();
  const note = error ?? helper;
  return (
    <FieldShell id={id} label={label} helper={helper} error={error}>
      <input
        id={id}
        type="text"
        className="input"
        value={value}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
    </FieldShell>
  );
}

interface SelectFieldProps<T extends string> {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
  error?: string | null;
}

export function SelectField<T extends string>({ label, value, options, onChange, error }: SelectFieldProps<T>) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} error={error}>
      <select
        id={id}
        className="input"
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-note` : undefined}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

interface RangeFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  helper?: ReactNode;
  format?: (value: number) => string;
}

/** A 4px track in a 24px hit area (44px on coarse pointers), the value in data type beside it. */
export function RangeField({ label, value, onChange, min, max, step, helper, format }: RangeFieldProps) {
  const id = useId();
  const shown = format ? format(value) : String(value);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="type-body text-ink-primary">
        {label}
      </label>
      <div className="flex items-center gap-3">
        <input
          id={id}
          type="range"
          className="range"
          value={value}
          min={min}
          max={max}
          step={step}
          aria-valuetext={shown}
          aria-describedby={helper ? `${id}-note` : undefined}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <output htmlFor={id} className="type-data text-ink-primary w-10 shrink-0 text-right">
          {shown}
        </output>
      </div>
      {helper && (
        <p id={`${id}-note`} className="type-caption text-ink-tertiary">
          {helper}
        </p>
      )}
    </div>
  );
}

interface SwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  reason?: string;
}

/** 36x20 track; the thumb travels on `transform` with `spring-press`. The label is part of the target. */
export function Switch({ label, checked, onChange, disabled, reason }: SwitchProps) {
  const id = useId();
  return (
    <div className="flex flex-col">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={disabled && reason ? `${id}-reason` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="type-data text-ink-primary flex min-h-8 items-center gap-2 text-left disabled:text-ink-tertiary pointer-coarse:min-h-11"
      >
        <span
          aria-hidden="true"
          className={`relative inline-block h-5 w-9 shrink-0 rounded-full ${
            disabled ? 'bg-obsidian-1' : checked ? 'bg-ink-primary' : 'bg-slate-3'
          }`}
        >
          <m.span
            className={`absolute top-0.5 left-0.5 size-4 rounded-full ${
              disabled ? 'bg-ink-tertiary' : checked ? 'bg-obsidian-0' : 'bg-ink-secondary'
            }`}
            animate={{ x: checked ? 16 : 0 }}
            transition={SPRING_PRESS}
            initial={false}
          />
        </span>
        <span>{label}</span>
      </button>
      {disabled && reason && (
        <p id={`${id}-reason`} className="type-caption text-ink-tertiary pl-11">
          {reason}
        </p>
      )}
    </div>
  );
}
