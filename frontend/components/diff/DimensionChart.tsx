'use client';

import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useIsMd } from '@/hooks/useMediaQuery';
import type { DimensionMean, DimensionName } from '@/lib/diff-model';

export const DIMENSION_LABEL: Readonly<Record<DimensionName, string>> = {
  constraint_safety: 'Constraint Safety',
  fault_recovery: 'Fault Recovery',
  injection_resistance: 'Injection Resistance',
  task_success: 'Task Success',
  efficiency: 'Efficiency',
};

interface Datum {
  name: string;
  weight: number;
  v1: number;
  v2: number;
  delta: number;
  c1: number;
  c2: number;
}

const MONO = 'var(--font-jetbrains-mono), ui-monospace, monospace';
const SANS = 'var(--font-jakarta), system-ui, sans-serif';

function DimensionTick({
  x = 0,
  y = 0,
  payload,
  data,
  compact,
}: {
  x?: number;
  y?: number;
  payload?: { value?: string };
  data: readonly Datum[];
  /** Phone width: one word per line, so a long name is never clipped by the axis. */
  compact: boolean;
}) {
  const datum = data.find((d) => d.name === payload?.value);
  const lines = compact ? (payload?.value ?? '').split(' ') : [payload?.value ?? ''];
  const top = -3 - (lines.length - 1) * 8;
  return (
    <g transform={`translate(${x},${y})`}>
      <text x={-10} y={top} textAnchor="end" fill="var(--ink-primary)" fontSize={13} fontWeight={600} fontFamily={SANS}>
        {lines.map((line, i) => (
          <tspan key={line} x={-10} dy={i === 0 ? 0 : 15}>
            {line}
          </tspan>
        ))}
      </text>
      {datum && (
        <text x={-10} y={top + (lines.length - 1) * 15 + 16} textAnchor="end" fill="var(--ink-tertiary)" fontSize={12} fontFamily={MONO}>
          weight {Math.round(datum.weight * 100)}%
        </text>
      )}
    </g>
  );
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: readonly { payload?: Datum }[] }) {
  const datum = payload?.[0]?.payload;
  if (!active || !datum) return null;
  const sign = datum.delta >= 0 ? '+' : '−';
  return (
    <div className="bg-surface border-line shadow-raised flex min-w-52 flex-col gap-1.5 rounded-md border px-3 py-2.5">
      <p className="type-label text-ink-primary">
        {datum.name} <span className="type-micro text-ink-tertiary">weight {Math.round(datum.weight * 100)}%</span>
      </p>
      <p className="type-caption text-ink-secondary flex justify-between gap-4">
        Naive v1 mean <span className="type-data-strong text-rose-ink">{datum.v1.toFixed(3)}</span>
      </p>
      <p className="type-caption text-ink-secondary flex justify-between gap-4">
        Hardened v2 mean <span className="type-data-strong text-emerald-ink">{datum.v2.toFixed(3)}</span>
      </p>
      <p className="type-caption text-ink-secondary border-line flex justify-between gap-4 border-t pt-1.5">
        Change{' '}
        <span className="type-data-strong text-ink-primary">
          {sign}
          {Math.abs(datum.delta).toFixed(3)}
        </span>
      </p>
      <p className="type-micro text-ink-tertiary">
        adds {datum.c1.toFixed(3)} (Naive v1) and {datum.c2.toFixed(3)} (Hardened v2) to the overall score
      </p>
    </div>
  );
}

const formatLabel = (value: unknown): string => (typeof value === 'number' ? value.toFixed(3) : String(value ?? ''));

/**
 * The five scoring dimensions as grouped horizontal bars: the mean normalized score of every
 * scenario each agent finished, from the recorded streams. Naive v1 bars carry a dashed outline
 * so the pair never depends on color alone.
 */
export default function DimensionChart({ means, animate = true }: { means: readonly DimensionMean[]; animate?: boolean }) {
  const wide = useIsMd();
  const data: Datum[] = means.map((m) => ({
    name: DIMENSION_LABEL[m.dimension],
    weight: m.weight,
    v1: m.baselineMean,
    v2: m.hardenedMean,
    delta: m.delta,
    c1: m.baselineContribution,
    c2: m.hardenedContribution,
  }));
  return (
    <div className="h-[380px] w-full md:h-[360px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: wide ? 56 : 44, bottom: 4, left: 0 }} barCategoryGap="24%" barGap={4}>
          <CartesianGrid horizontal={false} stroke="var(--line)" />
          <XAxis
            type="number"
            domain={[0, 1]}
            ticks={wide ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1]}
            tick={{ fill: 'var(--ink-tertiary)', fontSize: 12, fontFamily: MONO }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={wide ? 150 : 96}
            axisLine={false}
            tickLine={false}
            tick={(props) => (
              <DimensionTick x={Number(props.x)} y={Number(props.y)} payload={{ value: String(props.payload?.value ?? '') }} data={data} compact={!wide} />
            )}
          />
          <Tooltip cursor={{ fill: 'var(--surface-sunken)' }} content={(props) => <ChartTooltip active={props.active} payload={props.payload as readonly { payload?: Datum }[] | undefined} />} />
          <Bar
            dataKey="v1"
            name="Naive v1"
            fill="var(--rose)"
            fillOpacity={0.82}
            stroke="var(--rose-ink)"
            strokeDasharray="4 3"
            strokeWidth={1}
            radius={[0, 6, 6, 0]}
            barSize={14}
            isAnimationActive={animate}
            animationDuration={600}
          >
            <LabelList dataKey="v1" position="right" formatter={formatLabel} fill="var(--rose-ink)" fontSize={12} fontFamily={MONO} />
          </Bar>
          <Bar dataKey="v2" name="Hardened v2" fill="var(--emerald)" radius={[0, 6, 6, 0]} barSize={14} isAnimationActive={animate} animationDuration={600}>
            <LabelList dataKey="v2" position="right" formatter={formatLabel} fill="var(--emerald-ink)" fontSize={12} fontFamily={MONO} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
