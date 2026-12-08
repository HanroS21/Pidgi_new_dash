import { Component, inject } from '@angular/core';
import { DashboardStore } from '../core/dashboard.store';
import { Channel, PERIODS } from '../core/models';

@Component({
  selector: 'app-controls',
  template: `
    <label>Partner
      <select [value]="store.partnerId()" (change)="store.selectPartner($any($event.target).value)">
        @for (p of store.partners(); track p.id) {
          <option [value]="p.id" [selected]="p.id === store.partnerId()">{{ p.name }}</option>
        }
      </select>
    </label>

    <label>Tenant
      <select [value]="store.tenantId() ?? ''"
              (change)="store.tenantId.set($any($event.target).value || null)">
        <option value="" [selected]="!store.tenantId()">All tenants</option>
        @for (t of store.tenants(); track t.id) {
          <option [value]="t.id" [selected]="t.id === store.tenantId()">{{ t.name }}</option>
        }
      </select>
    </label>

    <div class="group">
      <span class="cap">Channel</span>
      <div class="seg" role="group" aria-label="Channel">
        @for (c of channels; track c.id) {
          <button type="button" [class.on]="store.channel() === c.id" (click)="store.channel.set(c.id)">{{ c.label }}</button>
        }
      </div>
    </div>

    <div class="group">
      <span class="cap">Period</span>
      <div class="seg" role="group" aria-label="Period">
        @for (p of periods; track p.id) {
          <button type="button" [class.on]="store.periodId() === p.id" (click)="store.periodId.set(p.id)">{{ p.label }}</button>
        }
      </div>
    </div>
  `,
  styles: `
    :host { display: flex; gap: 1.1rem 1.5rem; flex-wrap: wrap; align-items: flex-end; }
    label, .group { display: grid; gap: .35rem; }
    label, .cap { font-size: .7rem; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; color: #a9c2f5; }
    select {
      padding: .6rem .8rem; font-size: .95rem; min-width: 11.5rem; color: var(--white);
      background: rgba(255, 255, 255, .08); border: 1px solid rgba(255, 255, 255, .22); border-radius: 10px; cursor: pointer;
    }
    select:hover { border-color: var(--blue-light); }
    select:focus-visible, button:focus-visible { outline: 2px solid var(--white); outline-offset: 2px; }
    option { color: var(--black); background: var(--white); }
    .seg { display: flex; padding: 3px; gap: 2px; background: rgba(255, 255, 255, .08); border: 1px solid rgba(255, 255, 255, .22); border-radius: 10px; }
    button {
      border: 0; background: transparent; color: #cfdcfb; font: inherit; font-size: .88rem; font-weight: 600;
      padding: .45rem .85rem; border-radius: 7px; cursor: pointer; transition: background .15s, color .15s;
    }
    button:hover { background: rgba(255, 255, 255, .12); color: var(--white); }
    button.on { background: var(--blue); color: var(--white); box-shadow: 0 2px 8px rgba(0, 0, 0, .3); }
  `,
})
export class Controls {
  protected readonly store = inject(DashboardStore);
  protected readonly periods = PERIODS;
  protected readonly channels: { id: Channel; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'sms', label: 'SMS' },
    { id: 'whatsapp', label: 'WhatsApp' },
  ];
}
