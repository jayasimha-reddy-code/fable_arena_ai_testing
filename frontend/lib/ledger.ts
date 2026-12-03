import type { TraceEvent } from './events';

/** One-line collapsed summary of an event, per the ledger table in frontend/DESIGN.md. */
export function summarizeEvent(event: TraceEvent): string {
  switch (event.type) {
    case 'run.started':
      return `seed ${event.seed} · ${event.agent_variant}`;
    case 'scenario.started':
      return `${event.title} · ${event.band}`;
    case 'state.transition':
      return `${event.from_state} → ${event.to_state}`;
    case 'tool.call':
      return event.tool_name;
    case 'tool.result':
      return event.status;
    case 'fault.injected':
      return `${event.fault.kind} · ${event.fault.fault_id}`;
    case 'constraint.check':
      return `${event.result.property_id} ${event.result.verdict} · ${event.result.constraint}`;
    case 'booking.committed':
      return `${event.booking.name} · ${event.booking.price_cents}¢`;
    case 'recovery.attempt':
      return `attempt ${event.attempt} · ${event.recovered ? 'recovered' : 'not recovered'}`;
    case 'escalation':
      return event.reason;
    case 'scenario.finished':
      return `${event.outcome} · ${event.confirmed_total_cents}¢`;
    case 'run.finished':
      return `${event.status} · ${event.trace_hash.slice(0, 8)}`;
    case 'heartbeat':
      return '';
  }
}

/** Verdict glyphs for P1-P4 badges: pass `·`, blocked `■`, violation `✕`. */
export const VERDICT_GLYPH = { pass: '·', blocked: '■', violation: '✕' } as const;
