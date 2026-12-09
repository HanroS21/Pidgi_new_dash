// Locks the README's check figures. If a query, a join or the formatting changes any of them,
// these tests fail. They run against the real database, so import pidgi_dashboard.sql first
// and set DB_PASSWORD (environment or api/.env).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApp, loadFormat, FULL } = require('./helpers');

let app;
let fmt;

before(async () => {
  app = await startApp();
  fmt = await loadFormat();
  // Fail loudly, with a useful message, if the data isn't there. A skipped test would hide it.
  const { status, body } = await app.get('summary', { partner: 'harbour', ...FULL });
  assert.equal(status, 200, 'API could not read the database. Import pidgi_dashboard.sql and set DB_PASSWORD.');
  assert.ok(body.length > 0, 'No Harbour rows found. Is pidgi_dashboard.sql imported?');
});
after(() => app.close());

/** What the card shows for one channel: formatted counts and the delivery rate. */
const shown = (r) => ({
  sent: fmt.formatCount(r.sent).replace(/\s/g, ' '), // en-ZA uses a non-breaking space
  delivered: fmt.formatCount(r.delivered).replace(/\s/g, ' '),
  rate: fmt.formatRate(fmt.deliveryRate(r.delivered, r.sent)),
});

const channel = (rows, name) => rows.find((r) => r.channel === name);

test('Harbour & Co, SMS, full period: 19 048 sent, 96.7% delivered', async () => {
  const { body } = await app.get('summary', { partner: 'harbour', ...FULL });
  const sms = channel(body, 'sms');
  assert.deepEqual(shown(sms), { sent: '19 048', delivered: '18 424', rate: '96.7%' });
  assert.equal(sms.billedParts, 20595);
  assert.equal(sms.seen, null, 'SMS has no seen figure');
});

test('City Ward Dental, SMS, 17-23 Nov: 221 sent, 208 delivered, 226 billed parts, 94.1%', async () => {
  const { body } = await app.get('summary', {
    partner: 'harbour', tenant: 'city-ward-dental', channel: 'sms', from: '2026-11-17', to: '2026-11-23',
  });
  assert.equal(body.length, 1, 'only the SMS channel should come back');
  const sms = body[0];
  assert.deepEqual(shown(sms), { sent: '221', delivered: '208', rate: '94.1%' });
  assert.equal(sms.billedParts, 226);
});

// The rest of the README's "Check figures" tables, so every partner is locked, not just Harbour.
const README_FIGURES = {
  harbour: {
    sms: { sent: '19 048', delivered: '18 424', rate: '96.7%', billedParts: 20595 },
    whatsapp: { sent: '9 314', delivered: '8 952', rate: '96.1%', seen: 7528 },
  },
  northline: {
    sms: { sent: '74 818', delivered: '65 901', rate: '88.1%', billedParts: 81999 },
    whatsapp: { sent: '27 168', delivered: '25 647', rate: '94.4%', seen: 21225 },
  },
  brightpath: {
    sms: { sent: '11 834', delivered: '10 810', rate: '91.3%', billedParts: 13283 },
    whatsapp: { sent: '20 318', delivered: '19 636', rate: '96.6%', seen: 17682 },
  },
};

for (const [partner, expected] of Object.entries(README_FIGURES)) {
  test(`README check figures for ${partner}, full period, both channels`, async () => {
    const { body } = await app.get('summary', { partner, ...FULL });
    for (const [ch, want] of Object.entries(expected)) {
      const row = channel(body, ch);
      assert.ok(row, `${partner} ${ch} missing`);
      assert.deepEqual(shown(row), { sent: want.sent, delivered: want.delivered, rate: want.rate }, `${partner} ${ch}`);
      if (ch === 'sms') assert.equal(row.billedParts, want.billedParts, `${partner} sms billed parts`);
      else assert.equal(row.seen, want.seen, `${partner} whatsapp seen`);
    }
  });
}

test('a partner is exactly the sum of its tenants, for every partner and channel', async () => {
  const { body: partners } = await app.get('partners');
  for (const p of partners) {
    const { body: tenants } = await app.get('tenants', { partner: p.id });
    const { body: whole } = await app.get('summary', { partner: p.id, ...FULL });
    for (const ch of ['sms', 'whatsapp']) {
      let sent = 0, delivered = 0;
      for (const t of tenants) {
        const { body } = await app.get('summary', { partner: p.id, tenant: t.id, ...FULL });
        const row = channel(body, ch);
        sent += row?.sent ?? 0;
        delivered += row?.delivered ?? 0;
      }
      assert.equal(channel(whole, ch).sent, sent, `${p.id} ${ch} sent`);
      assert.equal(channel(whole, ch).delivered, delivered, `${p.id} ${ch} delivered`);
    }
  }
});

test('delivery rate: sent of 0 is 0%, and rates keep one decimal', () => {
  assert.equal(fmt.formatRate(fmt.deliveryRate(0, 0)), '0.0%');
  assert.equal(fmt.formatRate(fmt.deliveryRate(18424, 19048)), '96.7%');
  assert.equal(fmt.formatRate(fmt.deliveryRate(208, 221)), '94.1%');
});
