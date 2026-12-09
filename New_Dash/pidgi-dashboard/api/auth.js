// Login + bearer-token auth with no extra dependencies.
// Credentials come from env (DASH_USER, DASH_PASSWORD); DASH_SECRET signs tokens.
const crypto = require('crypto');

const USER = process.env.DASH_USER || 'admin';
const PASSWORD = process.env.DASH_PASSWORD;
if (!PASSWORD) {
  console.error('DASH_PASSWORD is not set. Copy api/.env.example to api/.env and fill it in.');
  process.exit(1);
}
// The secret signs login tokens. It must be fixed: if it changed on every start, each restart would
// silently sign everyone out. So there is no fallback: no secret, no server.
const SECRET = process.env.DASH_SECRET;
if (!SECRET || SECRET.length < 32) {
  console.error(
    [
      'DASH_SECRET is missing or too short (it needs 32 or more characters).',
      'Set it in api/.env. To make one, run:',
      `  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`,
    ].join('\n'),
  );
  process.exit(1);
}
const TTL_MS = 8 * 60 * 60 * 1000;

// Compare via scrypt hashes so timing doesn't reveal the password length or content.
const SALT = crypto.randomBytes(16);
const hash = (s) => crypto.scryptSync(String(s), SALT, 32);
const PASSWORD_HASH = hash(PASSWORD);
const USER_HASH = hash(USER);
const same = (a, b) => crypto.timingSafeEqual(a, b);

const sign = (payload) => crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');

function issue(username) {
  const payload = Buffer.from(JSON.stringify({ u: username, exp: Date.now() + TTL_MS })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

function verify(token) {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !same(expected, given)) return null;
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
  return data.exp > Date.now() ? data : null;
}

// Very small in-memory throttle: 8 failed attempts per IP per minute.
const failures = new Map();
function throttled(ip) {
  const now = Date.now();
  const list = (failures.get(ip) || []).filter((t) => now - t < 60_000);
  failures.set(ip, list);
  return list.length >= 8;
}

function loginHandler(req, res) {
  const ip = req.ip;
  if (throttled(ip)) return res.status(429).json({ error: 'Too many attempts. Try again in a minute.' });
  const { username, password } = req.body || {};
  const ok = same(hash(username ?? ''), USER_HASH) & same(hash(password ?? ''), PASSWORD_HASH);
  if (!ok) {
    failures.get(ip).push(Date.now());
    return res.status(401).json({ error: 'Incorrect username or password.' });
  }
  res.json({ token: issue(USER), username: USER });
}

function requireAuth(req, res, next) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  const data = m && verify(m[1]);
  if (!data) return res.status(401).json({ error: 'Not signed in.' });
  req.user = data.u;
  next();
}

module.exports = { loginHandler, requireAuth, issue, verify };
