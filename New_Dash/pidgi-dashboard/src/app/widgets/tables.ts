import { Component, computed, inject } from '@angular/core';
import { DashboardStore } from '../core/dashboard.store';
import { downloadCsv } from '../core/export';
import { deliveryRate, formatCount, formatRate } from '../core/format';
import { LoadState } from '../core/load-state';
import { valueOr } from '../core/resource';

const CARD = `
  :host { display: block; background: var(--surface); border-radius: 16px; box-shadow: var(--shadow); padding: 1.3rem 1.5rem; }
  :host(.busy) .body { opacity: .55; transition: opacity .2s; }
  h2 { margin: 0 0 .9rem; font-size: 1.05rem; color: var(--heading); display: flex; align-items: center; gap: .5rem; }
  h2::before { content: ''; width: 4px; height: 1.05rem; border-radius: 4px; background: var(--blue); }
  .export {
    margin-left: auto; font: inherit; font-size: .72rem; font-weight: 700; letter-spacing: .05em; text-transform: uppercase;
    color: var(--link); background: var(--soft); border: 0; border-radius: 8px; padding: .35rem .7rem; cursor: pointer;
    display: inline-flex; align-items: center; gap: .35rem; transition: filter .15s;
  }
  .export:hover { filter: brightness(.95); }
  .export:focus-visible { outline: 2px solid var(--link); outline-offset: 2px; }
  /* A scrollable region has to be reachable by keyboard, or its hidden columns can't be read. */
  .scroll { overflow-x: auto; border-radius: 8px; }
  .scroll:focus-visible { outline: 2px solid var(--link); outline-offset: 2px; }
  table { width: 100%; border-collapse: collapse; font-size: .9rem; }
  th { text-align: left; padding: .5rem .6rem; color: var(--muted); font-weight: 700; font-size: .72rem; text-transform: uppercase; letter-spacing: .06em; border-bottom: 2px solid var(--heading); }
  td { padding: .65rem .6rem; border-bottom: 1px solid var(--line); }
  tbody tr:last-child td { border-bottom: 0; }
  tbody tr:hover { background: var(--soft); }
  .n { text-align: right; font-variant-numeric: tabular-nums; }
  .strong { font-weight: 700; color: var(--heading); }
  .empty { color: var(--muted); }
  .track { height: 8px; border-radius: 99px; background: var(--soft); overflow: hidden; min-width: 80px; }
  .fill { height: 100%; border-radius: 99px; background: var(--blue); transition: width .4s ease; }
`;

const DOWNLOAD_ICON = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>`;

@Component({
  selector: 'app-tenant-breakdown',
  imports: [LoadState],
  host: { '[class.busy]': 'store.breakdownRes.isLoading()', '[attr.aria-busy]': 'store.breakdownRes.isLoading()' },
  template: `
    <h2>Tenant breakdown
      @if (store.breakdownRes.hasValue()) {
        <button type="button" class="export no-print" (click)="exportCsv()" title="Download as CSV">${DOWNLOAD_ICON} CSV</button>
      }
    </h2>
    @if (!store.breakdownRes.hasValue()) {
      <app-load-state [res]="store.breakdownRes" label="tenant breakdown" />
    } @else {
      <div class="body scroll" tabindex="0" role="region" aria-label="Tenant breakdown table">
        <table>
          <thead><tr><th>Tenant</th><th class="n">SMS sent</th><th class="n">WhatsApp sent</th><th class="n">Delivery rate</th></tr></thead>
          <tbody>
            @for (r of rows(); track r.id) {
              <tr>
                <td class="strong">{{ r.name }}</td><td class="n">{{ r.sms }}</td><td class="n">{{ r.wa }}</td>
                <td class="n"><span class="rate">{{ r.rate }}</span></td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: [CARD, `.rate { background: var(--soft); color: var(--link); font-weight: 700; padding: .15rem .55rem; border-radius: 999px; }`],
})
export class TenantBreakdown {
  protected readonly store = inject(DashboardStore);
  protected readonly rows = computed(() =>
    valueOr(this.store.breakdownRes, []).map((r) => ({
      id: r.id, name: r.name, sms: formatCount(r.smsSent), wa: formatCount(r.whatsappSent),
      rate: formatRate(deliveryRate(r.delivered, r.sent)),
    })),
  );

  protected exportCsv(): void {
    const data = valueOr(this.store.breakdownRes, []);
    downloadCsv(this.store.exportName('tenant-breakdown'), [
      ['Pidgi tenant breakdown'],
      ...this.store.exportMeta(),
      [],
      ['Tenant', 'SMS sent', 'WhatsApp sent', 'Delivery rate (%)'],
      ...data.map((r) => [r.name, r.smsSent, r.whatsappSent, deliveryRate(r.delivered, r.sent)]),
    ]);
  }
}

@Component({
  selector: 'app-package-usage',
  imports: [LoadState],
  host: { '[class.busy]': 'store.usageRes.isLoading()', '[attr.aria-busy]': 'store.usageRes.isLoading()' },
  template: `
    <h2>Package usage
      @if (store.usageRes.hasValue()) {
        <button type="button" class="export no-print" (click)="exportCsv()" title="Download as CSV">${DOWNLOAD_ICON} CSV</button>
      }
    </h2>
    @if (!store.usageRes.hasValue()) {
      <app-load-state [res]="store.usageRes" label="package usage" />
    } @else {
      <ul class="body">
        @for (r of rows(); track r.id) {
          <li [class.over]="r.over">
            <div class="top">
              <span class="strong">{{ r.name }}</span>
              <span class="pct">{{ r.pct }}@if (r.over) { <em>over limit</em> }</span>
            </div>
            <div class="track"><div class="fill" [style.width.%]="r.width"></div></div>
            <div class="sub"><span>{{ r.pkg }}</span><span>{{ r.used }} / {{ r.limit }}</span></div>
          </li>
        }
      </ul>
    }
  `,
  styles: [CARD, `
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 1.1rem; }
    .top, .sub { display: flex; justify-content: space-between; gap: .75rem; }
    .top { margin-bottom: .4rem; }
    .pct { font-weight: 800; color: var(--heading); font-variant-numeric: tabular-nums; }
    .sub { margin-top: .35rem; font-size: .78rem; color: var(--muted); font-variant-numeric: tabular-nums; }
    .over .fill { background: var(--ink); }
    .over .track { background: var(--track-over); }
    em { font-style: normal; font-size: .68rem; text-transform: uppercase; letter-spacing: .05em; background: var(--ink); color: var(--surface); padding: .12rem .5rem; border-radius: 999px; margin-left: .5rem; vertical-align: middle; }
  `],
})
export class PackageUsage {
  protected readonly store = inject(DashboardStore);
  protected readonly rows = computed(() =>
    valueOr(this.store.usageRes, []).map((r) => {
      const pct = r.packageLimit ? Math.round((r.used / r.packageLimit) * 1000) / 10 : 0;
      return {
        id: r.id, name: r.name, pkg: r.packageName, used: formatCount(r.used), limit: formatCount(r.packageLimit),
        pct: formatRate(pct), // shown uncapped: an over-limit tenant stays over the limit
        width: Math.min(100, pct), over: r.used > r.packageLimit,
      };
    }),
  );

  protected exportCsv(): void {
    const data = valueOr(this.store.usageRes, []);
    downloadCsv(this.store.exportName('package-usage'), [
      ['Pidgi package usage'],
      ...this.store.exportMeta(),
      [],
      ['Tenant', 'Package', 'Counts', 'Used', 'Limit', 'Usage (%)', 'Over limit'],
      ...data.map((r) => [
        r.name, r.packageName, r.packageCounts === 'sms_parts' ? 'SMS parts' : 'WhatsApp sent',
        r.used, r.packageLimit,
        r.packageLimit ? Math.round((r.used / r.packageLimit) * 1000) / 10 : 0,
        r.used > r.packageLimit ? 'Yes' : 'No',
      ]),
    ]);
  }
}

@Component({
  selector: 'app-failure-reasons',
  imports: [LoadState],
  host: { '[class.busy]': 'store.failuresRes.isLoading()', '[attr.aria-busy]': 'store.failuresRes.isLoading()' },
  template: `
    <h2>Top failure reasons</h2>
    @if (!store.failuresRes.hasValue()) {
      <app-load-state [res]="store.failuresRes" label="failure reasons" />
    } @else {
      <ol class="body">
        @for (r of rows(); track r.label) {
          <li>
            <div class="top"><span>{{ r.label }}</span><b>{{ r.count }}</b></div>
            <div class="track"><div class="fill" [style.width.%]="r.width"></div></div>
          </li>
        } @empty {
          <li class="empty">No failures in view.</li>
        }
      </ol>
    }
  `,
  styles: [CARD, `
    ol { list-style: none; margin: 0; padding: 0; display: grid; gap: .95rem; }
    .top { display: flex; justify-content: space-between; gap: .75rem; margin-bottom: .35rem; font-size: .88rem; }
    b { color: var(--heading); font-variant-numeric: tabular-nums; }
    .fill { background: linear-gradient(90deg, var(--navy-2), var(--blue)); }
  `],
})
export class FailureReasons {
  protected readonly store = inject(DashboardStore);
  protected readonly rows = computed(() => {
    const data = valueOr(this.store.failuresRes, []);
    const max = Math.max(1, ...data.map((r) => r.count));
    return data.map((r) => ({ label: r.label, count: formatCount(r.count), width: (r.count / max) * 100 }));
  });
}

@Component({
  selector: 'app-recent-messages',
  imports: [LoadState],
  host: { '[class.busy]': 'store.messagesRes.isLoading()', '[attr.aria-busy]': 'store.messagesRes.isLoading()' },
  template: `
    <h2>Recent messages</h2>
    @if (!store.messagesRes.hasValue()) {
      <app-load-state [res]="store.messagesRes" label="recent messages" />
    } @else {
      <div class="body scroll" tabindex="0" role="region" aria-label="Recent messages table">
        <table>
          <thead><tr><th>Time</th><th>Tenant</th><th>Channel</th><th>Template</th><th>Recipient</th><th>Status</th><th>Parts / encoding</th></tr></thead>
          <tbody>
            @for (m of rows(); track m.id) {
              <tr>
                <td class="time">{{ m.sentAt }}</td>
                <td class="strong">{{ m.tenant }}</td>
                <td><span class="ch" [class.wa]="m.channel === 'whatsapp'">{{ m.channel === 'sms' ? 'SMS' : 'WhatsApp' }}</span></td>
                <td>{{ m.template }}</td>
                <td class="mono">{{ m.recipient }}</td>
                <td><span class="pill" [class.good]="m.good">{{ m.status }}</span></td>
                <td>{{ m.channel === 'sms' ? m.parts + ' · ' + m.encoding : '' }}</td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="empty">No matching messages.</td></tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: [CARD, `
    :host { grid-column: 1 / -1; }
    td { white-space: nowrap; }
    .time { color: var(--muted); font-variant-numeric: tabular-nums; }
    .mono { font-variant-numeric: tabular-nums; color: var(--muted); }
    .ch { background: var(--blue); color: var(--white); font-size: .72rem; font-weight: 700; padding: .15rem .6rem; border-radius: 999px; }
    .ch.wa { background: var(--navy-2); }
    .pill { font-size: .72rem; font-weight: 700; letter-spacing: .03em; padding: .15rem .6rem; border-radius: 999px; background: var(--surface); color: var(--ink); border: 1.5px solid var(--ink); }
    .pill.good { background: var(--soft); color: var(--link); border-color: var(--link); }
  `],
})
export class RecentMessages {
  protected readonly store = inject(DashboardStore);
  protected readonly rows = computed(() =>
    valueOr(this.store.messagesRes, []).map((m) => ({
      ...m, sentAt: m.sentAt.slice(0, 16),
      good: m.status === 'DELIVERED' || m.status === 'SEEN',
    })),
  );
}
