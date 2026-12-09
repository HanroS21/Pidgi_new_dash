import { Component, computed, inject } from '@angular/core';
import { DashboardStore } from '../core/dashboard.store';
import { deliveryRate, formatCount, formatRate } from '../core/format';
import { LoadState } from '../core/load-state';
import { valueOr } from '../core/resource';

type Dir = 'up' | 'down' | 'flat';

const dirOf = (n: number): Dir => (n > 0.05 ? 'up' : n < -0.05 ? 'down' : 'flat');
const ARROW: Record<Dir, string> = { up: '▲', down: '▼', flat: '▬' };
const round1 = (n: number) => Math.round(n * 10) / 10;

@Component({
  selector: 'app-summary-cards',
  imports: [LoadState],
  host: { '[class.busy]': 'store.summaryRes.isLoading()', '[attr.aria-busy]': 'store.summaryRes.isLoading()' },
  template: `
    @if (!store.summaryRes.hasValue()) {
      <app-load-state class="full" [res]="store.summaryRes" label="summary figures" variant="cards" />
    }
    @for (c of cards(); track c.channel) {
      <section class="card" [class.wa]="c.channel === 'whatsapp'">
        <header>
          <span class="chip">{{ c.title }}</span>
          <span class="rate">{{ c.rate }} <small>delivered</small></span>
        </header>

        <div class="big">{{ c.sent }}</div>
        <div class="label">Messages sent</div>

        <div class="bar"><div [style.width.%]="c.ratePct"></div></div>

        <dl>
          <div><dt>Delivered</dt><dd>{{ c.delivered }}</dd></div>
          <div><dt>Delivery rate</dt><dd>{{ c.rate }}</dd></div>
          @for (e of c.extras; track e.label) {
            <div><dt>{{ e.label }}</dt><dd>{{ e.value }}</dd></div>
          }
        </dl>

        @if (c.compare; as cmp) {
          <div class="cmp">
            @if (cmp.kind === 'delta') {
              <span class="delta" [attr.data-dir]="cmp.rateDir"
                    [title]="'Delivery rate vs ' + cmp.label">{{ cmp.rateText }} <small>rate</small></span>
              <span class="delta" [attr.data-dir]="cmp.volDir"
                    [title]="'Average daily volume vs ' + cmp.label">{{ cmp.volText }} <small>volume/day</small></span>
              <span class="vs">vs {{ cmp.label }}@if (cmp.partial) { <em>partial</em> }</span>
            } @else {
              <span class="vs">{{ cmp.text }}</span>
            }
          </div>
        }
      </section>
    }
  `,
  styles: `
    .full { grid-column: 1 / -1; }
    :host(.busy) .card { opacity: .6; transition: opacity .2s; }
    :host { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.25rem; }
    .card {
      position: relative; overflow: hidden; color: var(--white); padding: 1.4rem 1.5rem 1.3rem;
      border-radius: 16px; box-shadow: var(--shadow);
      background: linear-gradient(135deg, var(--blue) 0%, #1747b8 100%);
    }
    .card.wa { background: linear-gradient(135deg, var(--navy) 0%, #14316d 100%); }
    :host-context(:root[data-theme='dark']) .card.wa { background: linear-gradient(135deg, #14316d 0%, #1b3f8a 100%); }
    .card::after {
      content: ''; position: absolute; right: -50px; top: -50px; width: 170px; height: 170px;
      border-radius: 50%; background: rgba(255, 255, 255, .08);
    }
    header { display: flex; align-items: center; justify-content: space-between; margin-bottom: .9rem; }
    .chip { background: rgba(255, 255, 255, .16); padding: .25rem .75rem; border-radius: 999px; font-size: .8rem; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; }
    .rate { font-weight: 700; font-size: 1.05rem; position: relative; z-index: 1; }
    .rate small { font-weight: 500; opacity: .75; font-size: .75rem; }
    .big { font-size: 2.9rem; font-weight: 800; letter-spacing: -.03em; line-height: 1; font-variant-numeric: tabular-nums; }
    .label { opacity: .75; font-size: .85rem; margin: .3rem 0 1rem; }
    .bar { height: 6px; border-radius: 99px; background: rgba(255, 255, 255, .22); overflow: hidden; margin-bottom: 1.1rem; }
    .bar div { height: 100%; background: var(--white); border-radius: 99px; transition: width .4s ease; }
    dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(80px, 1fr)); gap: .75rem; margin: 0; padding-top: 1rem; border-top: 1px solid rgba(255, 255, 255, .2); }
    dt { font-size: .72rem; text-transform: uppercase; letter-spacing: .06em; opacity: .7; }
    dd { margin: .2rem 0 0; font-size: 1.1rem; font-weight: 700; font-variant-numeric: tabular-nums; }

    .cmp { display: flex; flex-wrap: wrap; align-items: center; gap: .45rem .5rem; margin-top: 1rem; padding-top: .9rem; border-top: 1px solid rgba(255, 255, 255, .2); font-size: .8rem; }
    .delta { display: inline-flex; align-items: baseline; gap: .3rem; padding: .22rem .6rem; border-radius: 999px; font-weight: 700; background: rgba(255, 255, 255, .16); font-variant-numeric: tabular-nums; }
    .delta small { font-weight: 500; opacity: .75; font-size: .7rem; }
    .delta[data-dir='up'] { background: var(--white); color: #1747b8; }
    .card.wa .delta[data-dir='up'] { color: var(--navy); }
    .delta[data-dir='down'] { background: var(--black); color: var(--white); }
    .vs { opacity: .8; }
    .vs em { font-style: normal; margin-left: .35rem; padding: .05rem .4rem; border-radius: 99px; border: 1px solid rgba(255, 255, 255, .5); font-size: .68rem; text-transform: uppercase; letter-spacing: .04em; }
  `,
})
export class SummaryCards {
  protected readonly store = inject(DashboardStore);

  protected readonly cards = computed(() => {
    const rows = valueOr(this.store.summaryRes, []);
    const prevWindow = this.store.previous();
    const prevRows = valueOr(this.store.previousSummaryRes, undefined);
    const curDays = this.store.periodDays();

    return rows.map((r) => {
      const rate = deliveryRate(r.delivered, r.sent);

      type Compare =
        | { kind: 'note'; text: string }
        | { kind: 'delta'; label: string; partial: boolean; rateText: string; rateDir: Dir; volText: string; volDir: Dir }
        | null;
      let compare: Compare = null;

      if (!prevWindow) {
        compare = { kind: 'note', text: 'No earlier data to compare' };
      } else if (this.store.previousSummaryRes.error()) {
        compare = { kind: 'note', text: 'Comparison unavailable right now' };
      } else if (prevRows) {
        const p = prevRows.find((x) => x.channel === r.channel);
        const label = this.store.previousLabel();
        if (!p || p.sent === 0) {
          compare = { kind: 'note', text: `No traffic in ${label} to compare` };
        } else {
          const rateDelta = round1(rate - deliveryRate(p.delivered, p.sent));
          const volDelta = round1(((r.sent / curDays) / (p.sent / prevWindow.days) - 1) * 100);
          const rd = dirOf(rateDelta);
          const vd = dirOf(volDelta);
          compare = {
            kind: 'delta', label, partial: prevWindow.partial,
            rateText: `${ARROW[rd]} ${Math.abs(rateDelta).toFixed(1)} pts`, rateDir: rd,
            volText: `${ARROW[vd]} ${Math.abs(volDelta).toFixed(1)}%`, volDir: vd,
          };
        }
      }

      return {
        channel: r.channel,
        title: r.channel === 'sms' ? 'SMS' : 'WhatsApp',
        sent: formatCount(r.sent),
        delivered: formatCount(r.delivered),
        rate: formatRate(rate),
        ratePct: rate,
        extras:
          r.channel === 'sms'
            ? [{ label: 'Billed parts', value: formatCount(r.billedParts) }]
            : [
                { label: 'Seen', value: formatCount(r.seen) },
                // seen rate = seen / delivered
                { label: 'Seen rate', value: formatRate(r.delivered ? Math.round(((r.seen ?? 0) / r.delivered) * 1000) / 10 : 0) },
              ],
        compare,
      };
    });
  });
}
