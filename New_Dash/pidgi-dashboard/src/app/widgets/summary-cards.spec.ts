import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService, Filters } from '../core/api.service';
import { DashboardStore } from '../core/dashboard.store';
import { ChannelSummary } from '../core/models';
import { SummaryCards } from './summary-cards';

// These rows are the README's check figures. The card is tested for what it SHOWS from them.
// That the database really produces them is locked by api/test/check-figures.test.js.
const HARBOUR_FULL: ChannelSummary[] = [
  { channel: 'sms', sent: 19048, delivered: 18424, billedParts: 20595, seen: null },
  { channel: 'whatsapp', sent: 9314, delivered: 8952, billedParts: null, seen: 7528 },
];
const CITY_WARD_SMS_17_23: ChannelSummary[] = [
  { channel: 'sms', sent: 221, delivered: 208, billedParts: 226, seen: null },
];

function apiStub(summary: (f: Filters) => ChannelSummary[]): Partial<ApiService> {
  return {
    partners: () => of([{ id: 'harbour', name: 'Harbour & Co' }]),
    tenants: () => of([{
      id: 'city-ward-dental', partnerId: 'harbour', name: 'City Ward Dental',
      packageName: 'SMS 2 000', packageLimit: 2000, packageCounts: 'sms_parts' as const,
    }]),
    summary: (f) => of(summary(f)),
    daily: () => of([]), breakdown: () => of([]), usage: () => of([]),
    failures: () => of([]), messages: () => of([]),
  };
}

async function render(summary: (f: Filters) => ChannelSummary[]) {
  TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: apiStub(summary) }] });
  const store = TestBed.inject(DashboardStore);
  const fixture = TestBed.createComponent(SummaryCards);
  const settle = async () => { await fixture.whenStable(); fixture.detectChanges(); };
  await settle();
  const text = () => (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');
  return { store, fixture, settle, text };
}

describe('SummaryCards check figures', () => {
  it('Harbour & Co, full period: SMS 19 048 sent, 96.7% delivered, 20 595 billed parts', async () => {
    const { text } = await render(() => HARBOUR_FULL);
    const t = text();
    expect(t).toContain('19 048');
    expect(t).toContain('18 424');
    expect(t).toContain('96.7%');
    expect(t).toContain('20 595');
    // WhatsApp card
    expect(t).toContain('9 314');
    expect(t).toContain('96.1%');
    expect(t).toContain('7 528');
  });

  it('City Ward Dental, SMS, 17-23 Nov: 221 sent, 208 delivered, 226 billed parts, 94.1%', async () => {
    const { store, settle, text } = await render((f) =>
      f.tenant === 'city-ward-dental' && f.channel === 'sms' && f.from === '2026-11-17' ? CITY_WARD_SMS_17_23 : [],
    );
    store.tenantId.set('city-ward-dental');
    store.channel.set('sms');
    store.periodId.set('17-23');
    await settle();
    await settle();
    const t = text();
    expect(t).toContain('221');
    expect(t).toContain('208');
    expect(t).toContain('226');
    expect(t).toContain('94.1%');
    expect(t).not.toContain('WhatsApp');
  });
});
