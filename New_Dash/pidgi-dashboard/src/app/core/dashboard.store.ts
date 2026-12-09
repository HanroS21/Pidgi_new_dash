import { Injectable, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ApiService, Filters } from './api.service';
import { DATA_START, addDays, daysBetween, formatRange } from './dates';
import { Cell } from './export';
import { Channel, PERIODS } from './models';
import { valueOr } from './resource';

export interface PreviousWindow {
  from: string;
  to: string;
  days: number;
  /** True when the earlier window is cut short because data starts on 1 Nov. */
  partial: boolean;
}

@Injectable({ providedIn: 'root' })
export class DashboardStore {
  private readonly api = inject(ApiService);

  // Controls. The page opens on Harbour & Co with no tenant selected.
  readonly partnerId = signal('harbour');
  readonly tenantId = signal<string | null>(null);
  readonly channel = signal<Channel>('all');
  readonly periodId = signal(PERIODS[0].id);

  readonly partnersRes = rxResource({ stream: () => this.api.partners() });
  readonly partners = computed(() => valueOr(this.partnersRes, []));

  readonly tenantsRes = rxResource({
    params: () => this.partnerId(),
    stream: ({ params }) => this.api.tenants(params),
  });
  /** Only the selected partner's tenants. */
  readonly tenants = computed(() => valueOr(this.tenantsRes, []));

  readonly partnerName = computed(
    () => this.partners().find((p) => p.id === this.partnerId())?.name ?? '',
  );
  readonly tenantName = computed(
    () => this.tenants().find((t) => t.id === this.tenantId())?.name ?? '',
  );

  readonly period = computed(() => PERIODS.find((p) => p.id === this.periodId())!);
  readonly periodDays = computed(() => daysBetween(this.period().from, this.period().to).length);

  /** Filters every widget reads. A tenant, when chosen, replaces the partner sum. */
  readonly filters = computed<Filters>(() => ({
    partner: this.partnerId(),
    tenant: this.tenantId(),
    channel: this.channel() === 'all' ? null : (this.channel() as 'sms' | 'whatsapp'),
    from: this.period().from,
    to: this.period().to,
  }));

  selectPartner(id: string): void {
    this.partnerId.set(id);
    this.tenantId.set(null); // changing the partner clears the tenant
  }

  readonly summaryRes = rxResource({
    params: () => this.filters(),
    stream: ({ params }) => this.api.summary(params),
  });

  readonly dailyRes = rxResource({ params: () => this.filters(), stream: ({ params }) => this.api.daily(params) });
  readonly breakdownRes = rxResource({ params: () => this.filters(), stream: ({ params }) => this.api.breakdown(params) });
  readonly usageRes = rxResource({ params: () => this.filters(), stream: ({ params }) => this.api.usage(params) });
  readonly overageRes = rxResource({ params: () => this.filters(), stream: ({ params }) => this.api.overage(params) });
  readonly failuresRes = rxResource({ params: () => this.filters(), stream: ({ params }) => this.api.failures(params) });
  readonly messagesRes = rxResource({ params: () => this.filters(), stream: ({ params }) => this.api.messages(params) });

  // ---- Previous period comparison -------------------------------------------------------------

  /** The same number of days directly before the period, cut off where the data starts. */
  readonly previous = computed<PreviousWindow | null>(() => {
    const { from } = this.period();
    const n = this.periodDays();
    const to = addDays(from, -1);
    if (to < DATA_START) return null; // nothing earlier exists
    const wanted = addDays(from, -n);
    const start = wanted < DATA_START ? DATA_START : wanted;
    return { from: start, to, days: daysBetween(start, to).length, partial: start !== wanted };
  });

  readonly previousLabel = computed(() => {
    const p = this.previous();
    return p ? formatRange(p.from, p.to) : '';
  });

  readonly previousSummaryRes = rxResource({
    params: () => {
      const p = this.previous();
      return p ? { ...this.filters(), from: p.from, to: p.to } : undefined; // undefined = don't load
    },
    stream: ({ params }) => this.api.summary(params),
  });

  // ---- Day drill-down ------------------------------------------------------------------------

  readonly selectedDay = signal<string | null>(null);
  /** The selected day, but only while it falls inside the chosen period. */
  readonly activeDay = computed(() => {
    const d = this.selectedDay();
    const { from, to } = this.period();
    return d && d >= from && d <= to ? d : null;
  });

  private readonly dayFilters = computed(() => {
    const d = this.activeDay();
    return d ? { ...this.filters(), from: d, to: d } : undefined;
  });

  readonly daySummaryRes = rxResource({ params: () => this.dayFilters(), stream: ({ params }) => this.api.summary(params) });
  readonly dayBreakdownRes = rxResource({ params: () => this.dayFilters(), stream: ({ params }) => this.api.breakdown(params) });
  readonly dayFailuresRes = rxResource({ params: () => this.dayFilters(), stream: ({ params }) => this.api.failures(params) });

  /** Step to the previous or next day without leaving the period. */
  stepDay(delta: number): void {
    const d = this.activeDay();
    if (!d) return;
    const next = addDays(d, delta);
    const { from, to } = this.period();
    if (next >= from && next <= to) this.selectedDay.set(next);
  }

  // ---- Export --------------------------------------------------------------------------------

  /** Retries every request that failed, so one click recovers the whole page after an outage. */
  retryFailed(): void {
    const all = [
      this.partnersRes, this.tenantsRes, this.summaryRes, this.previousSummaryRes, this.dailyRes, this.breakdownRes,
      this.usageRes, this.overageRes, this.failuresRes, this.messagesRes,
      this.daySummaryRes, this.dayBreakdownRes, this.dayFailuresRes,
    ];
    for (const r of all) if (r.error()) r.reload();
  }

  /** Context lines put at the top of every CSV so a file explains itself. */
  readonly exportMeta = computed<Cell[][]>(() => {
    const p = this.period();
    const ch = this.channel();
    return [
      ['Partner', this.partnerName()],
      ['Tenant', this.tenantName() || 'All tenants'],
      ['Channel', ch === 'all' ? 'All' : ch === 'sms' ? 'SMS' : 'WhatsApp'],
      ['Period', `${p.from} to ${p.to}`],
    ];
  });

  exportName(kind: string): string {
    const p = this.period();
    const who = this.tenantId() ?? this.partnerId();
    return `pidgi-${kind}-${who}-${p.from}_${p.to}.csv`;
  }
}
