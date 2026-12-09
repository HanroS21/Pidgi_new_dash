// DASH_SECRET: the API must refuse to start without it, and tokens must survive a restart.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');

const AUTH = path.join(__dirname, '..', 'auth.js');
const LONG_SECRET = 'a-fixed-secret-that-is-at-least-32-characters-long';

/** Loads auth.js in a fresh process with exactly this environment. */
function runAuth(env, code = `const a = require(${JSON.stringify(AUTH)}); console.log(a.issue('admin'));`) {
  return spawnSync(process.execPath, ['-e', code], {
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...env },
    encoding: 'utf8',
  });
}

test('refuses to start without DASH_SECRET', () => {
  const r = runAuth({ DASH_PASSWORD: 'pw' });
  assert.notEqual(r.status, 0, 'must exit with an error');
  assert.match(r.stderr, /DASH_SECRET is missing/);
  assert.equal(r.stdout.trim(), '', 'must not hand out a token');
});

test('refuses a secret that is too short', () => {
  const r = runAuth({ DASH_PASSWORD: 'pw', DASH_SECRET: 'short' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /too short/);
});

test('starts with a proper secret', () => {
  const r = runAuth({ DASH_PASSWORD: 'pw', DASH_SECRET: LONG_SECRET });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.trim().includes('.'), 'a signed token was issued');
});

test('a token issued before a restart still verifies after it', () => {
  const env = { DASH_PASSWORD: 'pw', DASH_SECRET: LONG_SECRET };
  const token = runAuth(env).stdout.trim(); // process one, then it exits
  const verify = `const a = require(${JSON.stringify(AUTH)}); console.log(JSON.stringify(a.verify(${JSON.stringify(token)})));`;
  const second = runAuth(env, verify); // process two: a "restart" with the same secret
  assert.equal(JSON.parse(second.stdout).u, 'admin');
});

test('a token signed with a different secret is rejected', () => {
  const token = runAuth({ DASH_PASSWORD: 'pw', DASH_SECRET: LONG_SECRET }).stdout.trim();
  const verify = `const a = require(${JSON.stringify(AUTH)}); console.log(JSON.stringify(a.verify(${JSON.stringify(token)})));`;
  const other = runAuth({ DASH_PASSWORD: 'pw', DASH_SECRET: 'a-different-secret-that-is-also-32-chars-long!' }, verify);
  assert.equal(other.stdout.trim(), 'null');
});

test('the app will not load without a secret', () => {
  // Skip api/.env on purpose: pass an empty DASH_SECRET and a throwaway cwd-independent run.
  const r = spawnSync(process.execPath, ['-e', `process.env.DASH_PASSWORD='pw'; delete process.env.DASH_SECRET; require(${JSON.stringify(path.join(__dirname, '..', 'app.js'))});`], {
    encoding: 'utf8', env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
  });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /DASH_SECRET is missing/);
});
