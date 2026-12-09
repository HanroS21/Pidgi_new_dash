import { Component, computed, inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { DashboardStore } from '../core/dashboard.store';
import { describeError } from '../core/load-state';
import { Channel, PERIODS } from '../core/models';

const valueOf = (e: Event) => (e.target as HTMLSelectElement).value;

@Component({
  selector: 'app-controls',
  template: `
    <label>Partner
      <select [value]="store.partnerId()" (change)="store.selectPartner(valueOf($event))">
        @for (p of store.partners(); track p.id) {
          <option [value]="p.id" [selected]="p.id === store.partnerId()">{{ p.name }}</option>
        }
      </select>
    </label>

    <label>Tenant
      <select [value]="store.tenantId() ?? ''" (change)="store.tenantId.set(valueOf($event) || null)">
        <option value="" [selected]="!store.tenantId()">All tenants</option>
        @for (t of store.tenants(); track t.id) {
          <option [value]="t.id" [selected]="t.id === store.tenantId()">{{ t.name }}</option>
        }
      </select>
    </label>

    <div class="group">
      <span class="cap" id="cap-channel">Channel</span>
      <div class="seg" role="group" aria-labelledby="cap-channel">
        @for (c of channels; track c.id) {
          <button type="button" [class.on]="store.channel() === c.id" [attr.aria-pressed]="store.channel() === c.id"
                  (click)="store.channel.set(c.id)">{{ c.label }}</button>
        }
      </div>
    </div>

    <div class="group">
      <span class="cap" id="cap-period">Period</span>
      <div class="seg" role="group" aria-labelledby="cap-period">
        @for (p of periods; track p.id) {
          <button type="button" [class.on]="store.periodId() === p.id" [attr.aria-pressed]="store.periodId() === p.id"
                  (click)="store.periodId.set(p.id)">{{ p.label }}</button>
        }
      </div>
    </div>

    @if (problem(); as p) {
      <p class="problem" role="alert">
        {{ p.kind === 'expired' ? 'Your session has expired.' : p.title + '.' }}
        @if (p.kind === 'expired') {
          <button type="button" (click)="auth.signInAgain()">Sign in again</button>
        } @else {
          <button type="button" (click)="retry()">Try again</button>
        }
      </p>
    }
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
    .problem { flex-basis: 100%; margin: 0; display: flex; align-items: center; gap: .75rem; font-size: .88rem; color: var(--white); }
    .problem button { background: var(--blue); }
  `,
})
export class Controls {
  protected readonly store = inject(DashboardStore);
  protected readonly auth = inject(AuthService);
  protected readonly valueOf = valueOf;

  /** Why the partner or tenant list could not load, in words a person can act on. */
  protected readonly problem = computed(() => {
    const partners = this.store.partnersRes.error();
    const err = partners ?? this.store.tenantsRes.error();
    return err ? describeError(err, partners ? 'partner list' : 'tenant list') : null;
  });
  protected readonly periods = PERIODS;
  protected readonly channels: { id: Channel; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'sms', label: 'SMS' },
    { id: 'whatsapp', label: 'WhatsApp' },
  ];

  protected retry(): void {
    this.store.retryFailed();
  }
}
