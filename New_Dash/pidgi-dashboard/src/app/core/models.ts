export type Channel = 'all' | 'sms' | 'whatsapp';

export interface Partner {
  id: string;
  name: string;
}

export interface Tenant {
  id: string;
  partnerId: string;
  name: string;
  packageName: string;
  packageLimit: number;
  packageCounts: 'sms_parts' | 'whatsapp_sent';
}

export interface ChannelSummary {
  channel: 'sms' | 'whatsapp';
  sent: number;
  delivered: number;
  billedParts: number | null;
  seen: number | null;
}

export interface Period {
  id: string;
  label: string;
  from: string;
  to: string;
}

export const PERIODS: Period[] = [
  { id: 'full', label: '1–23 Nov 2026', from: '2026-11-01', to: '2026-11-23' },
  { id: '10-23', label: '10–23 Nov', from: '2026-11-10', to: '2026-11-23' },
  { id: '17-23', label: '17–23 Nov', from: '2026-11-17', to: '2026-11-23' },
];

export interface DailyPoint { date: string; channel: 'sms' | 'whatsapp'; sent: number; }
export interface BreakdownRow {
  id: string; name: string; smsSent: number; whatsappSent: number; sent: number; delivered: number;
}
export interface UsageRow {
  id: string; name: string; packageName: string; packageLimit: number;
  packageCounts: 'sms_parts' | 'whatsapp_sent'; used: number;
}
export interface FailureRow { label: string; count: number; }
export interface MessageRow {
  id: string; sentAt: string; tenant: string; channel: 'sms' | 'whatsapp'; template: string;
  recipient: string; status: string; parts: number | null; encoding: string | null;
}

export interface OverageTenant {
  id: string;
  name: string;
  packageName: string;
  packageCounts: 'sms_parts' | 'whatsapp_sent';
  limit: number;
  used: number;
  overBy: number;
  /** Percent over the limit (negative when under). */
  overPct: number;
  usedPct: number;
  crossedOn: string | null;
}
export interface OverageTop extends OverageTenant {
  over: boolean;
  /** Running total of package usage, one point per day. */
  series: { date: string; cumulative: number }[];
}
export interface Overage {
  top: OverageTop | null;
  tenants: OverageTenant[];
}
