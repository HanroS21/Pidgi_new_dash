// Bad input is refused with a 400, and the pure format checks never reach MySQL.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startApp, FULL } = require('./helpers');
const { createPool } = require('../db');

const ok = { partner: 'harbour', ...FULL };
const queries = []; // every SQL statement the app sends to MySQL
let app;

before(async () => {
  const real = createPool();
  const spy = { query: (sql, ...rest) => { queries.push(String(sql)); return real.query(sql, ...rest); }, end: () => real.end() };
  app = await startApp(spy);
});
after(() => app.close());
beforeEach(() => { queries.length = 0; });

const ENDPOINTS = ['summary', 'daily', 'breakdown', 'usage', 'failures', 'messages'];

test('a valid request still works (and does reach the database)', async () => {
  for (const ep of ENDPOINTS) {
    const { status } = await app.get(ep, ok);
    assert.equal(status, 200, ep);
  }
  assert.ok(queries.length > 0);
});

test('a nonsense channel is a 400 on every data route, with no query at all', async () => {
  for (const channel of ['email', 'SMS', 'sms OR 1=1', '', "sms'; DROP TABLE daily_stats;--"]) {
    for (const ep of ENDPOINTS) {
      const { status, body } = await app.get(ep, { ...ok, channel });
      assert.equal(status, 400, `${ep} channel=${JSON.stringify(channel)}`);
      assert.equal(body.field, 'channel');
    }
  }
  assert.equal(queries.length, 0, 'MySQL must not be touched for a bad channel');
});

test('a bad date is a 400, with no query at all', async () => {
  const bad = ['2026-13-01', '2026-02-30', '2026-11-1', '11/01/2026', 'yesterday', '2026-11-01T00:00:00Z', '', "2026-11-01' OR '1'='1"];
  for (const from of bad) {
    const { status, body } = await app.get('summary', { ...ok, from });
    assert.equal(status, 400, `from=${from}`);
    assert.equal(body.field, 'from');
  }
  for (const to of bad) {
    const { status, body } = await app.get('summary', { ...ok, to });
    assert.equal(status, 400, `to=${to}`);
    assert.equal(body.field, 'to');
  }
  assert.equal(queries.length, 0, 'MySQL must not be touched for a bad date');
});

test('from after to is a 400', async () => {
  const { status, body } = await app.get('summary', { ...ok, from: '2026-11-23', to: '2026-11-01' });
  assert.equal(status, 400);
  assert.equal(body.field, 'from');
});

test('missing partner, from or to is a 400', async () => {
  assert.equal((await app.get('summary', { ...FULL })).status, 400);
  assert.equal((await app.get('summary', { partner: 'harbour', to: FULL.to })).status, 400);
  assert.equal((await app.get('summary', { partner: 'harbour', from: FULL.from })).status, 400);
});

test('a malformed partner or tenant id is a 400 without a query', async () => {
  for (const partner of ["x' OR '1'='1", 'HARBOUR', '../etc', 'a b', '-harbour']) {
    assert.equal((await app.get('summary', { ...ok, partner })).status, 400, partner);
  }
  assert.equal((await app.get('summary', { ...ok, tenant: "x'; --" })).status, 400);
  assert.equal(queries.length, 0);
});

test('an unknown partner is a 400 and never runs a data query', async () => {
  const { status, body } = await app.get('summary', { ...ok, partner: 'nobody' });
  assert.equal(status, 400);
  assert.equal(body.field, 'partner');
  assert.ok(queries.every((q) => !q.includes('daily_stats')), 'no figures were queried');
});

test('a tenant from a different partner is a 400', async () => {
  const { status, body } = await app.get('summary', { ...ok, tenant: 'northline-stores' });
  assert.equal(status, 400);
  assert.equal(body.field, 'tenant');
  assert.ok(queries.every((q) => !q.includes('daily_stats')));
});

test('an unknown tenant is a 400', async () => {
  assert.equal((await app.get('summary', { ...ok, tenant: 'no-such-tenant' })).status, 400);
});

test('repeated or unknown parameters are a 400', async () => {
  const dup = await fetch(`${app.base}/summary?partner=harbour&partner=northline&from=${FULL.from}&to=${FULL.to}`,
    { headers: { authorization: `Bearer ${app.token}` } });
  assert.equal(dup.status, 400);
  const extra = await app.get('summary', { ...ok, limit: '5' });
  assert.equal(extra.status, 400);
});

test('/tenants validates its partner too', async () => {
  assert.equal((await app.get('tenants', { partner: "x' OR 1=1" })).status, 400);
  assert.equal((await app.get('tenants', { partner: 'nobody' })).status, 400);
  assert.equal((await app.get('tenants', { partner: 'harbour' })).status, 200);
});

test('401 comes before 400: no token, no details about the request', async () => {
  const { status } = await app.get('summary', { channel: 'email' }, {});
  assert.equal(status, 401);
});

test('unknown API paths give a JSON 404', async () => {
  const { status, body } = await app.get('nope', {});
  assert.equal(status, 404);
  assert.ok(body.error);
});
