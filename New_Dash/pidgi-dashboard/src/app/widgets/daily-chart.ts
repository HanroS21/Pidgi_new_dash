import { Component, ElementRef, computed, inject } from '@angular/core';
import { DashboardStore } from '../core/dashboard.store';
import { daysBetween, formatLongDay } from '../core/dates';
import { formatCount } from '../core/format';
import { LoadState } from '../core/load-state';
import { valueOr } from '../core/resource';

const W = 640, H = 240, L = 48, R = 12, T = 12, B = 28;

@Component({
  selector: 'app-daily-chart',
  imports: [LoadState],
  host: { '[class.busy]': 'store.dailyRes.isLoading()', '[attr.aria-busy]': 'store.dailyRes.isLoading()' },
  template: `
    <h2>Daily messages sent <small>Click a day for details</small></h2>
    @if (!store.dailyRes.hasValue()) {
      <app-load-state [res]="store.dailyRes" label="daily chart" />
    } @else {
    <svg [attr.viewBox]="'0 0 ' + w + ' ' + h" role="group" aria-label="Daily sent by channel">
      <defs>
        @for (s of series(); track s.key) {
          <linearGradient [attr.id]="'g-' + s.key" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" [style.stop-color]="s.color" stop-opacity=".28" />
            <stop offset="1" [style.stop-color]="s.color" stop-opacity="0" />
          </linearGradient>
        }
      </defs>
      @for (t of ticks(); track t.y) {
        <line class="grid" [attr.x1]="l" [attr.x2]="w - r" [attr.y1]="t.y" [attr.y2]="t.y" stroke-dasharray="3 4" />
        <text class="axis" [attr.x]="l - 6" [attr.y]="t.y + 4" text-anchor="end" font-size="10">{{ t.label }}</text>
      }

      @if (selectedX() !== null) {
        <line class="sel" [attr.x1]="selectedX()" [attr.x2]="selectedX()" [attr.y1]="top" [attr.y2]="h - bottom" />
      }

      @for (s of series(); track s.key) {
        <polygon [attr.points]="s.area" [attr.fill]="'url(#g-' + s.key + ')'" />
        <polyline [attr.points]="s.points" fill="none" [style.stroke]="s.color" stroke-width="2.5" stroke-linejoin="round" />
        @for (p of s.dots; track p.date) {
          <circle class="dot" [class.on]="p.date === store.activeDay()" [attr.cx]="p.x" [attr.cy]="p.y" [attr.r]="p.date === store.activeDay() ? 5.5 : 3.5" [style.fill]="s.color" />
        }
      }

      @for (x of xLabels(); track x.label) {
        <text class="axis" [class.strong]="x.date === store.activeDay()" [attr.x]="x.x" [attr.y]="h - 8" text-anchor="middle" font-size="10">{{ x.label }}</text>
      }

      @for (c of columns(); track c.date) {
        <rect class="hit" [class.on]="c.date === store.activeDay()" [attr.x]="c.x" [attr.y]="top" [attr.width]="c.w" [attr.height]="h - top - bottom"
              tabindex="0" role="button" [attr.aria-label]="c.aria"
              (click)="pick(c.date)" (keydown.enter)="pick(c.date)" (keydown.space)="pick(c.date); $event.preventDefault()"
              (keydown.arrowright)="move($event, 1)" (keydown.arrowleft)="move($event, -1)"
              (keydown.home)="move($event, -99)" (keydown.end)="move($event, 99)">
          <title>{{ c.tip }}</title>
        </rect>
      }
    </svg>
    <p class="legend">
      @for (s of series(); track s.key) {
        <span><i [style.background]="s.color"></i>{{ s.name }}</span>
      }
    </p>
    }
  `,
  styles: `
    :host { display: block; background: var(--surface); border-radius: 16px; box-shadow: var(--shadow); padding: 1.3rem 1.5rem; grid-column: 1 / -1; }
    h2 { margin: 0 0 .75rem; font-size: 1.05rem; color: var(--heading); display: flex; align-items: baseline; gap: .75rem; flex-wrap: wrap; }
    h2 small { font-size: .78rem; font-weight: 500; color: var(--muted); }
    :host(.busy) svg { opacity: .55; transition: opacity .2s; }
    svg { width: 100%; height: auto; }
    .grid { stroke: var(--line); }
    .axis { fill: var(--muted); }
    .axis.strong { fill: var(--heading); font-weight: 700; }
    .sel { stroke: var(--link); stroke-width: 1.5; stroke-dasharray: 4 3; }
    .dot { stroke: var(--surface); stroke-width: 1.5; pointer-events: none; transition: r .12s; }
    .hit { fill: transparent; cursor: pointer; outline: none; }
    .hit:hover { fill: var(--link); fill-opacity: .08; }
    .hit.on { fill: var(--link); fill-opacity: .12; }
    .hit:focus-visible { stroke: var(--link); stroke-width: 2; }
    .legend { display: flex; gap: 1.25rem; margin: .5rem 0 0; font-size: .85rem; color: var(--muted); font-weight: 600; }
    i { display: inline-block; width: .7rem; height: .7rem; border-radius: 50%; margin-right: .3rem; }
  `,
})
export class DailyChart {
  protected readonly store = inject(DashboardStore);
  protected readonly w = W; protected readonly h = H; protected readonly l = L; protected readonly r = R;
  protected readonly top = T; protected readonly bottom = B;

  private readonly days = computed(() => daysBetween(this.store.period().from, this.store.period().to));

  private readonly data = computed(() => {
    const map = new Map<string, number>();
    for (const p of valueOr(this.store.dailyRes, [])) map.set(`${p.channel}|${p.date}`, p.sent);
    const ch = this.store.channel();
    const defs = [
      { key: 'sms', name: 'SMS', color: 'var(--series-sms)' },
      { key: 'whatsapp', name: 'WhatsApp', color: 'var(--series-wa)' },
    ].filter((d) => ch === 'all' || ch === d.key);
    return defs.map((d) => ({ ...d, values: this.days().map((day) => map.get(`${d.key}|${day}`) ?? 0) }));
  });

  private readonly max = computed(() => {
    const m = Math.max(0, ...this.data().flatMap((s) => s.values));
    const step = Math.pow(10, Math.max(0, String(Math.ceil(m)).length - 1));
    return Math.max(10, Math.ceil(m / step) * step);
  });

  private x(i: number) { const n = this.days().length; return n < 2 ? L : L + (i * (W - L - R)) / (n - 1); }
  private y(v: number) { return T + (1 - v / this.max()) * (H - T - B); }

  protected readonly series = computed(() =>
    this.data().map((s) => {
      const dots = s.values.map((v, i) => ({ date: this.days()[i], label: formatCount(v), x: this.x(i), y: this.y(v) }));
      const points = dots.map((d) => `${d.x},${d.y}`).join(' ');
      const base = H - B;
      const area = dots.length ? `${dots[0].x},${base} ${points} ${dots[dots.length - 1].x},${base}` : '';
      return { ...s, dots, points, area };
    }),
  );

  protected readonly ticks = computed(() =>
    [0, 0.5, 1].map((f) => ({ y: this.y(this.max() * f), label: formatCount(Math.round(this.max() * f)) })),
  );

  protected readonly xLabels = computed(() => {
    const step = this.days().length > 12 ? 2 : 1;
    const active = this.store.activeDay();
    return this.days()
      .map((d, i) => ({ date: d, label: d.slice(8), x: this.x(i), i }))
      .filter((p) => p.i % step === 0 || p.date === active);
  });

  /** One clickable column per day, centred on that day's x position. */
  protected readonly columns = computed(() => {
    const days = this.days();
    const step = days.length < 2 ? W - L - R : (W - L - R) / (days.length - 1);
    return days.map((date, i) => {
      const parts = this.data().map((s) => `${s.name} ${formatCount(s.values[i])}`).join(', ');
      return {
        date, x: Math.max(L - step / 2 + (i === 0 ? step / 2 : 0), this.x(i) - step / 2),
        w: i === 0 || i === days.length - 1 ? step / 2 : step,
        tip: `${date}: ${parts}`,
        aria: `${formatLongDay(date)}: ${parts}. Open details`,
      };
    });
  });

  protected readonly selectedX = computed(() => {
    const d = this.store.activeDay();
    const i = d ? this.days().indexOf(d) : -1;
    return i >= 0 ? this.x(i) : null;
  });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Arrow keys, Home and End move focus between days (Tab also reaches every day). */
  protected move(e: Event, by: number): void {
    e.preventDefault();
    const days = Array.from(this.host.nativeElement.querySelectorAll<SVGElement>('rect.hit'));
    const at = days.indexOf(e.target as SVGElement);
    const next = Math.min(days.length - 1, Math.max(0, at + by));
    days[next]?.focus();
  }

  protected pick(day: string): void {
    this.store.selectedDay.set(this.store.activeDay() === day ? null : day);
  }
}
