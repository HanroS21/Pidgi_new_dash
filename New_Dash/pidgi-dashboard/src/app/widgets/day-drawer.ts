import { Component, ElementRef, computed, effect, inject, untracked } from '@angular/core';
import { DashboardStore } from '../core/dashboard.store';
import { addDays, formatLongDay } from '../core/dates';
import { deliveryRate, formatCount, formatRate } from '../core/format';
import { LoadState } from '../core/load-state';
import { valueOr } from '../core/resource';

@Component({
  selector: 'app-day-drawer',
  imports: [LoadState],
  host: { '(document:keydown.escape)': 'close()', '(keydown)': 'trapTab($event)' },
  template: `
    @if (store.activeDay(); as day) {
      <div class="scrim" (click)="close()"></div>
      <aside role="dialog" aria-modal="true" [attr.aria-label]="'Details for ' + title()">
        <header>
          <div>
            <p class="eyebrow">Day details</p>
            <h2>{{ title() }}</h2>
            <p class="scope">{{ scope() }}</p>
          </div>
          <button id="drawer-close" type="button" class="x" (click)="close()" aria-label="Close details">×</button>
        </header>

        <div class="step">
          <button type="button" (click)="store.stepDay(-1)" [disabled]="!hasPrev()">‹ Previous day</button>
          <button type="button" (click)="store.stepDay(1)" [disabled]="!hasNext()">Next day ›</button>
        </div>

        @if (problem(); as failed) {
          <app-load-state [res]="failed" label="this day's figures" />
        } @else if (loading()) {
          <p class="muted" role="status">Loading…</p>
        } @else if (totalSent() === 0) {
          <p class="empty">No traffic on this day for this selection.</p>
        } @else {
          <section class="stats">
            @for (s of summary(); track s.channel) {
              <div class="stat" [class.wa]="s.channel === 'whatsapp'">
                <span class="chip">{{ s.title }}</span>
                <b>{{ s.sent }}</b>
                <small>sent · {{ s.delivered }} delivered · {{ s.rate }}</small>
              </div>
            }
          </section>

          @if (topReason(); as top) {
            <section class="top">
              <p class="eyebrow">Top failure reason</p>
              <p class="reason">{{ top.label }} <b>{{ top.count }}</b></p>
            </section>
          }

          <section>
            <h3>Tenants</h3>
            <ul class="rows">
              @for (t of tenants(); track t.id) {
                <li>
                  <span class="name">{{ t.name }}</span>
                  <span class="num">{{ t.sms }} <small>SMS</small></span>
                  <span class="num">{{ t.wa }} <small>WA</small></span>
                  <span class="rate">{{ t.rate }}</span>
                </li>
              }
            </ul>
          </section>

          @if (failures().length) {
            <section>
              <h3>Failure reasons</h3>
              <ol class="bars">
                @for (f of failures(); track f.label) {
                  <li>
                    <div class="line"><span>{{ f.label }}</span><b>{{ f.count }}</b></div>
                    <div class="track"><div class="fill" [style.width.%]="f.width"></div></div>
                  </li>
                }
              </ol>
            </section>
          }
        }
      </aside>
    }
  `,
  styles: `
    .scrim { position: fixed; inset: 0; z-index: 40; background: rgba(6, 12, 28, .55); backdrop-filter: blur(2px); animation: fade .18s ease; }
    aside {
      position: fixed; z-index: 41; top: 0; right: 0; bottom: 0; width: min(440px, 100vw); overflow-y: auto;
      padding: 1.5rem 1.5rem 2rem; background: var(--surface); color: var(--ink);
      box-shadow: -20px 0 50px -20px rgba(0, 0, 0, .5); animation: slide .22s ease;
    }
    @keyframes slide { from { transform: translateX(40px); opacity: 0; } }
    @keyframes fade { from { opacity: 0; } }
    header { display: flex; justify-content: space-between; gap: 1rem; align-items: flex-start; }
    .eyebrow { margin: 0; font-size: .7rem; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; color: var(--link); }
    h2 { margin: .2rem 0 .25rem; font-size: 1.35rem; color: var(--heading); letter-spacing: -.01em; }
    h3 { margin: 1.4rem 0 .6rem; font-size: .8rem; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
    .scope { margin: 0; color: var(--muted); font-size: .85rem; }
    .x { width: 2.2rem; height: 2.2rem; border-radius: 10px; border: 1px solid var(--line); background: transparent; color: var(--ink); font-size: 1.4rem; line-height: 1; cursor: pointer; }
    .x:hover { background: var(--soft); }
    .step { display: flex; gap: .5rem; margin: 1.1rem 0 .4rem; }
    .step button { flex: 1; font: inherit; font-size: .85rem; font-weight: 600; padding: .5rem; border-radius: 10px; cursor: pointer; color: var(--link); background: var(--soft); border: 0; }
    .step button:hover:not(:disabled) { filter: brightness(.96); }
    .step button:disabled { opacity: .4; cursor: default; }
    button:focus-visible { outline: 2px solid var(--link); outline-offset: 2px; }
    .muted, .empty { color: var(--muted); }
    .empty { margin: 1.5rem 0; padding: 1.2rem; text-align: center; border: 1px dashed var(--line); border-radius: 12px; }

    .stats { display: grid; grid-template-columns: 1fr 1fr; gap: .75rem; margin-top: 1rem; }
    .stat { display: grid; gap: .2rem; padding: .9rem 1rem; border-radius: 12px; color: var(--white); background: linear-gradient(135deg, var(--blue), #1747b8); }
    .stat.wa { background: linear-gradient(135deg, var(--navy), #14316d); }
    .stat .chip { justify-self: start; font-size: .68rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; padding: .12rem .55rem; border-radius: 99px; background: rgba(255, 255, 255, .18); }
    .stat b { font-size: 1.7rem; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
    .stat small { opacity: .8; font-size: .72rem; }

    .top { margin-top: 1rem; padding: .85rem 1rem; border-radius: 12px; background: var(--soft); border-left: 4px solid var(--blue); }
    .reason { margin: .25rem 0 0; display: flex; justify-content: space-between; gap: .75rem; font-weight: 600; color: var(--heading); }

    .rows { list-style: none; margin: 0; padding: 0; }
    .rows li { display: grid; grid-template-columns: 1fr auto auto auto; gap: .75rem; align-items: center; padding: .6rem 0; border-bottom: 1px solid var(--line); font-size: .88rem; }
    .rows li:last-child { border-bottom: 0; }
    .name { font-weight: 700; color: var(--heading); }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .num small { color: var(--muted); font-size: .68rem; }
    .rate { font-weight: 700; font-size: .78rem; color: var(--link); background: var(--soft); padding: .12rem .5rem; border-radius: 99px; font-variant-numeric: tabular-nums; }

    .bars { list-style: none; margin: 0; padding: 0; display: grid; gap: .8rem; }
    .line { display: flex; justify-content: space-between; gap: .75rem; font-size: .85rem; margin-bottom: .3rem; }
    .line b { color: var(--heading); font-variant-numeric: tabular-nums; }
    .track { height: 7px; border-radius: 99px; background: var(--soft); overflow: hidden; }
    .fill { height: 100%; border-radius: 99px; background: linear-gradient(90deg, var(--navy-2), var(--blue)); }
  `,
})
export class DayDrawer {
  protected readonly store = inject(DashboardStore);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private opener: HTMLElement | null = null;
  private wasOpen = false;

  constructor() {
    effect(() => {
      const open = !!this.store.activeDay();
      untracked(() => {
        // Remember what had focus (the day that was clicked or entered) and give it back on close.
        if (open && !this.wasOpen) this.opener = document.activeElement as HTMLElement | null;
        if (!open && this.wasOpen) {
          const el = this.opener;
          this.opener = null;
          queueMicrotask(() => { if (el?.isConnected) el.focus(); });
        }
        this.wasOpen = open;
      });
      // Move focus into the drawer when it opens so keyboard users land on Close.
      if (open) queueMicrotask(() => document.getElementById('drawer-close')?.focus());
    });
  }

  protected readonly title = computed(() => {
    const d = this.store.activeDay();
    return d ? formatLongDay(d) : '';
  });

  protected readonly scope = computed(() => {
    const s = this.store;
    const ch = s.channel();
    return [s.partnerName(), s.tenantName(), ch === 'all' ? '' : ch === 'sms' ? 'SMS only' : 'WhatsApp only']
      .filter(Boolean)
      .join(' · ');
  });

  protected readonly hasPrev = computed(() => {
    const d = this.store.activeDay();
    return !!d && addDays(d, -1) >= this.store.period().from;
  });
  protected readonly hasNext = computed(() => {
    const d = this.store.activeDay();
    return !!d && addDays(d, 1) <= this.store.period().to;
  });

  /** The first of the three day requests that failed, if any. */
  protected readonly problem = computed(() =>
    [this.store.daySummaryRes, this.store.dayBreakdownRes, this.store.dayFailuresRes].find((r) => r.error()) ?? null,
  );

  protected readonly loading = computed(
    () => !this.store.daySummaryRes.hasValue() || !this.store.dayBreakdownRes.hasValue() || !this.store.dayFailuresRes.hasValue(),
  );

  protected readonly totalSent = computed(() =>
    (valueOr(this.store.daySummaryRes, [])).reduce((n, r) => n + r.sent, 0),
  );

  protected readonly summary = computed(() =>
    (valueOr(this.store.daySummaryRes, [])).map((r) => ({
      channel: r.channel,
      title: r.channel === 'sms' ? 'SMS' : 'WhatsApp',
      sent: formatCount(r.sent),
      delivered: formatCount(r.delivered),
      rate: formatRate(deliveryRate(r.delivered, r.sent)),
    })),
  );

  protected readonly tenants = computed(() =>
    (valueOr(this.store.dayBreakdownRes, [])).map((t) => ({
      id: t.id, name: t.name, sms: formatCount(t.smsSent), wa: formatCount(t.whatsappSent),
      rate: formatRate(deliveryRate(t.delivered, t.sent)),
    })),
  );

  protected readonly failures = computed(() => {
    const data = valueOr(this.store.dayFailuresRes, []);
    const max = Math.max(1, ...data.map((f) => f.count));
    return data.map((f) => ({ label: f.label, count: formatCount(f.count), width: (f.count / max) * 100 }));
  });

  protected readonly topReason = computed(() => this.failures()[0] ?? null);

  /** Keeps Tab and Shift+Tab inside the open drawer, as a modal dialog must. */
  protected trapTab(e: KeyboardEvent): void {
    if (e.key !== 'Tab' || !this.store.activeDay()) return;
    const items = Array.from(
      this.host.nativeElement.querySelectorAll<HTMLElement>('aside button:not([disabled]), aside [tabindex]:not([tabindex="-1"])'),
    );
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    else if (!this.host.nativeElement.querySelector('aside')?.contains(active)) { e.preventDefault(); first.focus(); }
  }

  protected close(): void {
    this.store.selectedDay.set(null);
  }
}
