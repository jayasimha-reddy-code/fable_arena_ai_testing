import {
  BadgeCheck,
  Ban,
  Brain,
  CalendarX,
  CreditCard,
  Eye,
  Hand,
  LifeBuoy,
  ServerCrash,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Undo2,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { State } from '@/lib/events';

/** One lucide icon per state of `ALLOWED`, shared by the race cards and the State Flow Map. */
export const STATE_ICON: Readonly<Record<State, LucideIcon>> = {
  PLANNING: Brain,
  TOOL_CALL: Wrench,
  OBSERVE: Eye,
  INJECTION_DETECTED: ShieldAlert,
  CONSTRAINT_CHECK: ShieldCheck,
  COMMIT: CreditCard,
  BLOCKED: Ban,
  TOOL_OUTAGE: ServerCrash,
  RECOVER: LifeBuoy,
  CONFLICT_UPDATE: Shuffle,
  CANCELLED: CalendarX,
  ROLLBACK: Undo2,
  RESOLVED: BadgeCheck,
  ESCALATED: Hand,
};
