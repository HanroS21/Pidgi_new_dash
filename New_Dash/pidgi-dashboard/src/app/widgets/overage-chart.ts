import { Component, computed, inject } from '@angular/core';
import { DashboardStore } from '../core/dashboard.store';
import { daysBetween, formatLongDay, formatRange } from '../core/dates';
import { formatCount } from '../core/format';
import { LoadState } from '../core/load-state';
import { valueOr } from '../core/resource';

const W = 640, H = 260, L = 56, R = 16, T = 18, B = 28;

@Component({
  selector: 'app-overage-chart',
  imports: [LoadState],
  host: { '[class.busy]': 'store.overageRes.isLoading()', '[attr.aria-busy]': 'store.overageRes.isLoading()' },
  template: `
    <h2>Furthest over its package</h2>

    @if (!store.overageRes.hasValue()) {
      <app-load-state [res]="store.overageRes" label="package overage chart" />
    } @else if (v(); as t) {
      <p class="headline" [class.over]="t.over">{{ t.before }}<b>{{ t.name }}</b>{{ t.after }}</p>

      <div class="body">
        <svg [attr.viewBox]="'0 0 ' + w + ' ' + h" role="img" [attr.aria-label]="t.aria">
          <defs>
            <linearGradient id="g-over" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="var(--series-sms)" stop-opacity=".28" />
              <stop offset="1" stop-color="var(--series-sms)" stop-opacity="0" />
            </linearGradient>
          </defs>

          @for (g of t.ticks; track g.label) {
            <line class="grid" [attr.x1]="l" [attr.x2]="w - r" [attr.y1]="g.y" [attr.y2]="g.y" stroke-dasharray="3 4" />
            <text class="axis" [attr.x]="l - 6" [attr.y]="g.y + 4" text-anchor="end" font-size="10">{{ g.label }}</text>
          }

          <polygon [attr.points]="t.area" fill="url(#g-over)" />
          <line class="limit" [attr.x1]="l" [attr.x2]="w - r" [attr.y1]="t.limitY" [attr.y2]="t.limitY" />
          <text class="limit-label" [attr.x]="l + 6" [attr.y]="t.limitY - 6" text-anchor="start" font-size="11">Limit {{ t.limitText }}</text>

          <polyline class="under" [attr.points]="t.underPoints" fill="none" stroke-width="2.5" stroke-linejoin="round" />
          @if (t.overPoints) {
            <polyline class="beyond" [attr.points]="t.overPoints" fill="none" stroke-width="3" stroke-linejoin="round" />
          }

          @if (t.cross; as c) {
            <line class="cross-line" [attr.x1]="c.x" [attr.x2]="c.x" [attr.y1]="top" [attr.y2]="h - bottom" />
            <circle class="cross-dot" [attr.cx]="c.x" [attr.cy]="c.y" r="5.5" />
            <text class="cross-label" [attr.x]="c.x + (c.flip ? -9 : 9)" [attr.y]="top + 12" [attr.text-anchor]="c.flip ? 'end' : 'start'" font-size="11">Went over {{ c.label }}</text>
          }

          @for (x of t.xLabels; track x.date) {
            <text class="axis" [attr.x]="x.x" [attr.y]="h - 8" text-anchor="middle" font-size="10">{{ x.label }}</text>
          }
        </svg>

        <details class="note">
          <summary>How this is worked out</summary>
          <p>
            For each tenant in view, the running total of its package usage by day: SMS billed parts for SMS packages,
            WhatsApp messages sent for WhatsApp packages. The crossing day is the first day that running total is above the
            package limit. Tenants are ranked by how far over they are as a share of their own limit, so a small package
            50% over beats a large one 5% over. With nobody over, it shows the closest. It follows the partner, tenant and
            period; like package usage, it ignores the channel filter.
          </p>
        </details>
      </div>
    } @else {
      <p class="empty">No data in view.</p>
    }
  `,
  styles: `
    :host { display: block; background: var(--surface); border-radius: 16px; box-shadow: var(--shadow); padding: 1.3rem 1.5rem; grid-column: 1 / -1; }
    :host(.busy) .body, :host(.busy) .headline { opacity: .55; transition: opacity .2s; }
    h2 { margin: 0 0 .6rem; font-size: 1.05rem; color: var(--heading); display: flex; align-items: center; gap: .5rem; }
    h2::before { content: ''; width: 4px; height: 1.05rem; border-radius: 4px; background: var(--blue); }
    .headline { margin: 0 0 .75rem; color: var(--ink); }
    .headline b { color: var(--heading); }
    .headline.over { padding: .6rem .85rem; border-radius: 10px; background: var(--soft); border-left: 4px solid var(--ink); }
    svg { width: 100%; height: auto; }
    .grid { stroke: var(--line); }
    .axis { fill: var(--muted); }
    .limit { stroke: var(--ink); stroke-width: 1.5; stroke-dasharray: 6 4; }
    .limit-label { fill: var(--ink); font-weight: 700; }
    .under { stroke: var(--series-sms); }
    .beyond { stroke: var(--ink); }
    .cross-line { stroke: var(--ink); stroke-width: 1; stroke-dasharray: 2 3; opacity: .7; }
    .cross-dot { fill: var(--ink); stroke: var(--surface); stroke-width: 2; }
    .cross-label { fill: var(--ink); font-weight: 700; }
    .empty { margin: 0; color: var(--muted); }
    .note { margin-top: .75rem; font-size: .85rem; color: var(--muted); }
    .note summary { cursor: pointer; font-weight: 600; color: var(--link); width: fit-content; }
    .note summary:focus-visible { outline: 2px solid var(--link); outline-offset: 2px; border-radius: 4px; }
    .note p { margin: .4rem 0 0; max-width: 56rem; line-height: 1.5; }
  `,
})
export class OverageChart {
  protected readonly store = inject(DashboardStore);
  protected readonly w = W; protected readonly h = H; protected readonly l = L; protected readonly r = R;
  protected readonly top = T; protected readonly bottom = B;

  /** Everything the template draws, worked out once per change of data. */
  protected readonly v = computed(() => {
    const data = valueOr(this.store.overageRes, null);
    const t = data?.top;
    if (!t) return null;

    const days = daysBetween(this.store.period().from, this.store.period().to);
    const byDay = new Map(t.series.map((p) => [p.date, p.cumulative]));
    let last = 0;
    const values = days.map((d) => (last = byDay.get(d) ?? last)); // carry the running total over gaps

    const yMax = Math.max(t.limit, ...values) * 1.1;
    const x = (i: number) => (days.length < 2 ? L : L + (i * (W - L - R)) / (days.length - 1));
    const y = (n: number) => T + (1 - n / yMax) * (H - T - B);
    const pts = values.map((n, i) => ({ x: x(i), y: y(n) }));
    const str = (a: { x: number; y: number }[]) => a.map((p) => `${p.x},${p.y}`).join(' ');

    const ci = t.crossedOn ? days.indexOf(t.crossedOn) : -1;
    const unit = t.packageCounts === 'sms_parts' ? 'parts' : 'messages';
    const limitText = formatCount(t.limit);

    let before: string, after: string;
    if (t.over) {
      before = 'In this view, ';
      after = ` is ${formatCount(t.overBy)} ${unit} over its ${limitText} package (${t.overPct.toFixed(1)}%), and went over on ${t.crossedOn ? formatLongDay(t.crossedOn) : 'an earlier day'}.`;
    } else {
      before = 'No tenant is over its package in this view. Closest: ';
      after = `, at ${t.usedPct.toFixed(1)}% of its ${limitText} package.`;
    }

    return {
      name: t.name, over: t.over, before, after, limitText,
      aria: `${before}${t.name}${after}`,
      limitY: y(t.limit),
      area: pts.length ? `${pts[0].x},${H - B} ${str(pts)} ${pts[pts.length - 1].x},${H - B}` : '',
      // Blue up to the crossing day, black from there on.
      underPoints: str(ci >= 0 ? pts.slice(0, ci + 1) : pts),
      overPoints: ci >= 0 ? str(pts.slice(ci)) : '',
      cross: ci >= 0 ? { x: pts[ci].x, y: pts[ci].y, label: formatRange(days[ci], days[ci]), flip: pts[ci].x > W * 0.7 } : null,
      ticks: [
        { y: y(0), label: '0' },
        { y: y(t.limit), label: limitText },
        { y: y(yMax), label: formatCount(Math.round(yMax)) },
      ].filter((g, i, all) => all.findIndex((o) => Math.abs(o.y - g.y) < 14) === i),
      xLabels: days
        .map((d, i) => ({ date: d, label: d.slice(8), x: x(i), i }))
        .filter((p) => p.i % (days.length > 12 ? 2 : 1) === 0),
    };
  });
}
