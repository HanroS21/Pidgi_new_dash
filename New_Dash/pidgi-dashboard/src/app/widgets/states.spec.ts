import { HttpErrorResponse } from '@angular/common/http';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { Controls } from '../controls/controls';
import { ApiService } from '../core/api.service';
import { DashboardStore } from '../core/dashboard.store';
import { ChannelSummary } from '../core/models';
import { SummaryCards } from './summary-cards';
import { FailureReasons, PackageUsage, RecentMessages, TenantBreakdown } from './tables';

const ROWS: ChannelSummary[] = [{ channel: 'sms', sent: 19048, delivered: 18424, billedParts: 20595, seen: null }];
const http = (status: number, error?: unknown) => new HttpErrorResponse({ status, error });

/** Every data call is answered by `answer()`, which a test can change between renders. */
function setup(answer: () => Observable<unknown>) {
  let calls = 0;
  const reply = () => { calls++; return answer(); };
  const stub = {
    partners: () => of([{ id: 'harbour', name: 'Harbour & Co' }]),
    tenants: () => of([]),
    summary: reply, daily: reply, breakdown: reply, usage: reply, failures: reply, messages: reply,
  };
  TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: stub }] });
  TestBed.inject(DashboardStore);
  return { calls: () => calls };
}

/**
 * `pending`: the request never answers. Then whenStable() would wait forever (a loading request
 * keeps the app unstable), so settle with a short timer instead.
 */
async function render(component: Type<unknown>, pending = false) {
  const fixture = TestBed.createComponent(component);
  const settle = async () => {
    if (pending) await new Promise((r) => setTimeout(r, 20));
    else await fixture.whenStable();
    fixture.detectChanges();
  };
  await settle();
  await settle();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, el, settle, text: () => (el.textContent ?? '').replace(/\s+/g, ' ') };
}

describe('widget loading and error states', () => {
  it('summary cards show a loading state, not blank space', async () => {
    setup(() => NEVER);
    const { el, text } = await render(SummaryCards, true);
    expect(el.querySelector('[role="status"]')).toBeTruthy();
    expect(text()).toContain('Loading summary figures');
    expect(el.querySelector('.card')).toBeNull();
  });

  it('summary cards say the server cannot be reached, and Try again recovers', async () => {
    let failing = true;
    const s = setup(() => (failing ? throwError(() => http(0)) : of(ROWS)));
    const { el, settle, text } = await render(SummaryCards);

    expect(el.querySelector('[role="alert"]')).toBeTruthy();
    expect(text()).toContain("Can't reach the server");
    expect(el.querySelector('.card')).toBeNull();

    const before = s.calls();
    failing = false;
    (el.querySelector('app-load-state button') as HTMLButtonElement).click();
    await settle();
    await settle();

    expect(s.calls()).toBeGreaterThan(before);
    expect(text()).toContain('19 048');
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it('one Try again click recovers every widget that failed, not just that one', async () => {
    let failing = true;
    setup(() => (failing ? throwError(() => http(0)) : of(ROWS)));
    const cards = await render(SummaryCards);
    const table = await render(TenantBreakdown);
    expect(cards.text()).toContain("Can't reach the server");
    expect(table.text()).toContain("Can't reach the server");

    failing = false;
    (cards.el.querySelector('app-load-state button') as HTMLButtonElement).click();
    await cards.settle();
    await table.settle();
    await table.settle();

    expect(cards.text()).toContain('19 048');
    expect(table.text()).not.toContain("Can't reach the server");
    expect(table.el.querySelector('table')).toBeTruthy();
  });

  it('the partner controls say the session expired and offer sign in, not a useless retry', async () => {
    TestBed.configureTestingModule({
      providers: [{
        provide: ApiService,
        useValue: {
          partners: () => throwError(() => http(401)), tenants: () => of([]),
          summary: () => of([]), daily: () => of([]), breakdown: () => of([]), usage: () => of([]),
          failures: () => of([]), messages: () => of([]), overage: () => of({ top: null, tenants: [] }),
        },
      }],
    });
    TestBed.inject(DashboardStore);
    const { el, text } = await render(Controls);
    expect(text()).toContain('Your session has expired');
    expect(el.querySelector('.problem button')?.textContent).toContain('Sign in again');
    expect(text()).not.toContain('Try again');
  });

  it('an expired token (401) says the session expired and offers sign in', async () => {
    setup(() => throwError(() => http(401)));
    const { el, text } = await render(SummaryCards);
    expect(text()).toContain('Your session has expired');
    expect(text()).toContain('Sign in again');
    expect(text()).not.toContain('Try again');
    expect(el.querySelector('.card')).toBeNull();
  });

  it('a 400 shows the server\'s reason', async () => {
    setup(() => throwError(() => http(400, { error: '"channel" must be "sms" or "whatsapp".' })));
    const { text } = await render(SummaryCards);
    expect(text()).toContain('was refused');
    expect(text()).toContain('"channel" must be');
  });

  it('a server error (500) is reported as a server problem', async () => {
    setup(() => throwError(() => http(500)));
    const { text } = await render(SummaryCards);
    expect(text()).toContain('The server had a problem');
  });

  for (const [name, component] of [
    ['tenant breakdown', TenantBreakdown], ['package usage', PackageUsage],
    ['failure reasons', FailureReasons], ['recent messages', RecentMessages],
  ] as const) {
    it(`${name} shows an error, then a loading state, instead of looking empty`, async () => {
      setup(() => throwError(() => http(0)));
      const failed = await render(component);
      expect(failed.text()).toContain("Can't reach the server");
      expect(failed.el.querySelector('table, ul, ol')).toBeNull();
      TestBed.resetTestingModule();

      setup(() => NEVER);
      const loading = await render(component, true);
      expect(loading.el.querySelector('[role="status"]')).toBeTruthy();
    });
  }

  it('the scrollable tables can be reached with the keyboard', async () => {
    setup(() => of([]));
    for (const component of [TenantBreakdown, RecentMessages]) {
      const { el } = await render(component);
      const region = el.querySelector('[role="region"]');
      expect(region?.getAttribute('tabindex')).toBe('0');
      expect(region?.getAttribute('aria-label')).toBeTruthy();
    }
  });
});
