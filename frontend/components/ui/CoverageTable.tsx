import { Minus } from 'lucide-react';
import type { CoverageReport } from '@/lib/api-types';
import { coverageRows, gapChanges, signed, type CoverageGroup } from '@/lib/diff-model';

const GROUP_ORDER: readonly CoverageGroup[] = ['property', 'fault kind', 'attack kind', 'band', 'hard feature'];

const deltaText = (delta: number) =>
  delta === 0 ? <Minus size={12} aria-label="no change" className="ml-auto" /> : signed(delta, 0);
const deltaTone = (delta: number): string =>
  delta > 0 ? 'text-emerald-ink' : delta < 0 ? 'text-rose-ink' : 'text-ink-tertiary';

interface CoverageTableProps {
  before: CoverageReport;
  /** Null when nothing was mutated: the table then shows the base coverage on its own. */
  after: CoverageReport | null;
  caption?: string;
}

/**
 * Property, fault-kind, attack-kind, band and hard-feature counts, before and after a mutation,
 * with the delta and the gaps the mutation closed or opened. Every figure is the API's count.
 */
export function CoverageTable({ before, after, caption = 'Coverage before and after' }: CoverageTableProps) {
  const rows = coverageRows(before, after ?? before);
  const changes = after ? gapChanges(before, after) : { closed: [], opened: [] };
  const gaps = (after ?? before).gaps;
  return (
    <div className="flex flex-col gap-3">
      <table className="type-micro w-full border-collapse">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-ink-tertiary text-left">
            <th scope="col" className="type-label py-1 pr-2 font-medium">
              Count
            </th>
            <th scope="col" className="type-label w-14 py-1 text-right font-medium">
              Before
            </th>
            <th scope="col" className="type-label w-14 py-1 text-right font-medium">
              After
            </th>
            <th scope="col" className="type-label w-14 py-1 text-right font-medium">
              Change
            </th>
          </tr>
        </thead>
        {GROUP_ORDER.map((group) => {
          const groupRows = rows.filter((r) => r.group === group);
          if (groupRows.length === 0) return null;
          return (
            <tbody key={group} className="border-line border-t">
              {groupRows.map((row, index) => (
                <tr key={row.key} className="text-ink-secondary">
                  <th scope="row" className="py-0.5 pr-2 text-left font-normal">
                    {index === 0 && <span className="text-ink-tertiary mr-2">{group}</span>}
                    <span className="text-ink-primary">{row.key}</span>
                  </th>
                  <td className="py-0.5 text-right">{row.before}</td>
                  <td className="py-0.5 text-right">{row.after}</td>
                  <td className={`py-0.5 text-right ${deltaTone(row.delta)}`}>
                    {deltaText(row.delta)}
                    {row.delta > 0 ? <span className="sr-only"> more</span> : row.delta < 0 ? <span className="sr-only"> fewer</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          );
        })}
      </table>

      <div>
        <h4 className="type-label text-ink-tertiary">Gaps</h4>
        {gaps.length === 0 ? (
          <p className="type-caption text-ink-secondary">No coverage gaps.</p>
        ) : (
          <ul className="type-caption text-ink-secondary list-inside list-disc">
            {gaps.map((gap) => (
              <li key={gap}>
                {gap}
                {changes.opened.includes(gap) && <span className="text-amber-ink"> (opened by the mutation)</span>}
              </li>
            ))}
          </ul>
        )}
        {changes.closed.length > 0 && (
          <ul className="type-caption text-emerald-ink mt-1 list-inside list-disc">
            {changes.closed.map((gap) => (
              <li key={gap}>{gap} (closed by the mutation)</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
