// Shared setup for API tests: the real app, in-process, against the real pidgi_dashboard database.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

// DB settings come from the environment or api/.env (DB_PASSWORD etc.).
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

// Login settings are fixed for tests, so they never depend on anyone's real .env.
process.env.DASH_USER = 'test-user';
process.env.DASH_PASSWORD = 'test-password-123';
process.env.DASH_SECRET = 'test-secret-for-the-api-tests-only-0123456789';

const { createPool } = require('../db');
const { createApp } = require('../app');

/** Starts the app on a free port. Returns helpers plus a close() to call in `after`. */
async function startApp(pool = createPool()) {
  const server = createApp(pool).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  const login = await fetch(`${base}/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: process.env.DASH_USER, password: process.env.DASH_PASSWORD }),
  });
  const { token } = await login.json();

  const get = async (endpoint, params = {}, headers = { authorization: `Bearer ${token}` }) => {
    const res = await fetch(`${base}/${endpoint}?${new URLSearchParams(params)}`, { headers });
    return { status: res.status, body: await res.json().catch(() => null) };
  };

  return {
    base, token, get, pool,
    async close() {
      await new Promise((r) => server.close(r));
      await pool.end();
    },
  };
}

/** The dashboard's own number formatting, so tests check what a person actually sees. */
async function loadFormat() {
  const file = path.join(__dirname, '..', '..', 'src', 'app', 'core', 'format.ts');
  return import(pathToFileURL(file).href);
}

const FULL = { from: '2026-11-01', to: '2026-11-23' };

module.exports = { startApp, loadFormat, FULL };
