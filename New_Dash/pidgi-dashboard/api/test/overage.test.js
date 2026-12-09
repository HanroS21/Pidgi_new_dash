// /api/overage: which tenant is furthest over its package, and the day it crossed the limit.
// The expected answers are worked out here from the raw rows, in plain JS, not by the same SQL.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApp, FULL } = require('./helpers');

let app;
let tenants;
let daily;

before(async () => {
  app = await startApp();
  [tenants] = await app.pool.query('SELECT * FROM tenants');
  [daily] = await app.pool.query('SELECT * FROM daily_stats ORDER BY stat_date');
});
after(() => app.close());

const PERIODS = [['2026-11-01', '2026-11-23'], ['2026-11-10', '2026-11-23'], ['2026-11-17', '2026-11-23']];

/** Running package usage for one tenant, day by day, from the raw rows. */
function runningUsage(t, from, to) {
  const perDay = new Map();
  for (const d of daily) {
    if (d.tenant_id !== t.id || d.stat_date < from || d.stat_date > to) continue;
    const counts = (t.package_counts === 'sms_parts' && d.channel === 'sms') ? d.billed_parts
      : (t.package_counts === 'whatsapp_sent' && d.channel === 'whatsapp') ? d.sent : 0;
    perDay.set(d.stat_date, (perDay.get(d.stat_date) ?? 0) + (counts ?? 0));
  }
  let cum = 0;
  return [...perDay.keys()].sort().map((date) => ({ date, cumulative: (cum += perDay.get(date)) }));
}

function expected(partner, tenantId, from, to) {
  const rows = tenants
    .filter((t) => t.partner_id === partner && (!tenantId || t.id === tenantId))
    .map((t) => {
      const series = runningUsage(t, from, to);
      const used = series.length ? series[series.length - 1].cumulative : 0;
      const crossed = series.find((p) => p.cumulative > t.package_limit);
      return { id: t.id, limit: t.package_limit, used, crossedOn: crossed?.date ?? null, series,
        share: (used - t.package_limit) / t.package_limit };
    })
    .sort((a, b) => b.share - a.share || a.id.localeCompare(b.id));
  return rows;
}

test('Northline Retail, full period: Northline Stores is furthest over, with a real crossing day', async () => {
  const { status, body } = await app.get('overage', { partner: 'northline', ...FULL });
  assert.equal(status, 200);
  const top = body.top;
  assert.equal(top.id, 'northline-stores');
  assert.equal(top.over, true);
  assert.equal(top.used, 63155);
  assert.equal(top.limit, 60000);
  assert.equal(top.overBy, 3155);
  assert.equal(top.overPct, 5.3);

  // The crossing day is the first day the running total is above the limit, not before.
  assert.ok(top.crossedOn, 'a crossing day is reported');
  const at = top.series.findIndex((p) => p.date === top.crossedOn);
  assert.ok(top.series[at].cumulative > top.limit, 'above the limit on that day');
  assert.ok(at > 0 && top.series[at - 1].cumulative <= top.limit, 'not above it the day before');
  assert.equal(top.series.at(-1).cumulative, top.used, 'series ends at the total used');
});

test('matches an independent calculation for every partner, tenant and period', async () => {
  const [partners] = await app.pool.query('SELECT id FROM partners');
  for (const p of partners) {
    const ids = [null, ...tenants.filter((t) => t.partner_id === p.id).map((t) => t.id)];
    for (const tid of ids) {
      for (const [from, to] of PERIODS) {
        const tag = `${p.id}/${tid ?? 'all'}/${from}..${to}`;
        const want = expected(p.id, tid, from, to);
        const { body } = await app.get('overage', { partner: p.id, ...(tid && { tenant: tid }), from, to });

        assert.deepEqual(body.tenants.map((t) => t.id), want.map((w) => w.id), `rank order ${tag}`);
        assert.deepEqual(body.tenants.map((t) => t.used), want.map((w) => w.used), `used ${tag}`);
        assert.deepEqual(body.tenants.map((t) => t.crossedOn), want.map((w) => w.crossedOn), `crossing day ${tag}`);
        assert.deepEqual(body.top.series, want[0].series, `series ${tag}`);
        assert.equal(body.top.over, want[0].used > want[0].limit, `over flag ${tag}`);
      }
    }
  }
});

test('with nobody over, it reports the closest tenant and no crossing day', async () => {
  const { body } = await app.get('overage', { partner: 'harbour', ...FULL });
  assert.equal(body.top.over, false);
  assert.equal(body.top.crossedOn, null);
  assert.equal(body.top.overBy, 0);
  // Harbour Clinic has used 15 119 of 25 000 (60.5%), more of its package than City Ward Dental (35.3%).
  assert.equal(body.top.id, 'harbour-clinic', 'highest share of its package used');
  assert.equal(body.top.usedPct, 60.5);
});

test('one tenant selected: only that tenant', async () => {
  const { body } = await app.get('overage', { partner: 'northline', tenant: 'parcel-desk', ...FULL });
  assert.deepEqual(body.tenants.map((t) => t.id), ['parcel-desk']);
});

test('the same filters are enforced: bad input is a 400', async () => {
  assert.equal((await app.get('overage', { partner: 'northline', from: '2026-11-31', to: '2026-12-01' })).status, 400);
  assert.equal((await app.get('overage', { partner: 'northline', tenant: 'harbour-clinic', ...FULL })).status, 400);
  assert.equal((await app.get('overage', { partner: 'nobody', ...FULL })).status, 400);
});
