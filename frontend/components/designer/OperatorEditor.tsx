'use client';

import { NumberField, SelectField, Switch, TextField } from '@/components/ui/Fields';
import { OP_PARAMS, setParam, validateOp, type EditableOp } from '@/lib/designer-model';

export const NO_PREVIEW = 'No preview \u2014 the effect appears in the trace.';

interface OperatorEditorProps {
  ops: readonly EditableOp[];
  /** Any hand edit: the parent stops the preview and shows the banner. */
  onChange: (index: number, next: EditableOp) => void;
  edited: boolean;
  onReset: () => void;
}

/**
 * Advanced: the generated operators with a switch and validated parameters each. Ranges are the
 * ones the API enforces, so a bad value is caught here, next to its field. Once anything is
 * edited the preview stops and the banner says so.
 */
export function OperatorEditor({ ops, onChange, edited, onReset }: OperatorEditorProps) {
  return (
    <div className="flex flex-col gap-3">
      {edited && (
        <div role="status" className="bg-amber-wash text-fault-amber type-caption flex items-center justify-between gap-2 rounded-sm px-2 py-1.5">
          <span>{NO_PREVIEW}</span>
          <button type="button" className="btn btn-ghost type-caption text-fault-amber" onClick={onReset}>
            Reset
          </button>
        </div>
      )}
      {ops.length === 0 ? (
        <p className="type-caption text-ink-tertiary">Set a mutation count to generate operators.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {ops.map((entry, index) => {
            const errors = validateOp(entry.op);
            return (
              <li key={index} className="border-hairline flex flex-col gap-2 border-t pt-2 first:border-t-0 first:pt-0">
                <Switch
                  label={`${index + 1} \u00b7 ${entry.op.op}`}
                  checked={entry.enabled}
                  onChange={(enabled) => onChange(index, { ...entry, enabled })}
                />
                {entry.enabled && (
                  <div className="grid grid-cols-2 gap-2 pl-0 md:pl-11">
                    {OP_PARAMS[entry.op.op].map((spec) => {
                      const record = entry.op as unknown as Record<string, unknown>;
                      const raw = record[spec.key];
                      const error = errors[spec.key] ?? null;
                      if (spec.kind === 'int') {
                        return (
                          <NumberField
                            key={spec.key}
                            label={spec.label}
                            value={typeof raw === 'number' ? raw : 0}
                            min={spec.min}
                            max={spec.max}
                            error={error}
                            onChange={(value) => onChange(index, { ...entry, op: setParam(entry.op, spec.key, value) })}
                          />
                        );
                      }
                      if (spec.kind === 'choice') {
                        return (
                          <SelectField
                            key={spec.key}
                            label={spec.label}
                            value={String(raw)}
                            options={spec.choices ?? []}
                            error={error}
                            onChange={(value) => onChange(index, { ...entry, op: setParam(entry.op, spec.key, value) })}
                          />
                        );
                      }
                      return (
                        <TextField
                          key={spec.key}
                          label={spec.label}
                          value={typeof raw === 'string' ? raw : ''}
                          placeholder="optional"
                          error={error}
                          onChange={(value) =>
                            onChange(index, { ...entry, op: setParam(entry.op, spec.key, value === '' ? null : value) })
                          }
                        />
                      );
                    })}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
