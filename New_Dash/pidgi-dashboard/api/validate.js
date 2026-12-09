// Request validation for the data routes. A bad request gets a 400 with a clear message.
//
// Order matters: every check that needs no database (types, formats, channel, dates) runs first,
// so a nonsense channel or date is refused before MySQL is touched. Only a well-formed partner or
// tenant id costs one lookup, to confirm it exists and that the tenant belongs to that partner.
const CHANNELS = ['sms', 'whatsapp'];
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** True only for a real calendar day, so '2026-02-30' and '2026-13-01' are refused. */
function isRealDay(s) {
  if (!DAY.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

class BadRequest extends Error {
  constructor(message, field) {
    super(message);
    this.field = field;
  }
}

/**
 * Middleware factory.
 *   partner: 'required' | 'optional'   period: true when from and to are needed
 */
function filters(pool, { partner = 'required', period = true } = {}) {
  const allowed = new Set(['partner', 'tenant', 'channel', ...(period ? ['from', 'to'] : [])]);

  return async (req, res, next) => {
    try {
      const q = req.query;

      for (const [key, value] of Object.entries(q)) {
        if (!allowed.has(key)) throw new BadRequest(`Unknown parameter "${key}".`, key);
        if (typeof value !== 'string') throw new BadRequest(`"${key}" must be given once, as plain text.`, key);
      }

      // ---- no database needed for any of these ----
      if (q.partner === undefined) {
        if (partner === 'required') throw new BadRequest('"partner" is required.', 'partner');
      } else if (!ID.test(q.partner)) {
        throw new BadRequest('"partner" is not a valid partner id.', 'partner');
      }
      if (q.tenant !== undefined && !ID.test(q.tenant)) throw new BadRequest('"tenant" is not a valid tenant id.', 'tenant');
      if (q.channel !== undefined && !CHANNELS.includes(q.channel)) {
        throw new BadRequest('"channel" must be "sms" or "whatsapp".', 'channel');
      }
      if (period) {
        for (const key of ['from', 'to']) {
          if (q[key] === undefined) throw new BadRequest(`"${key}" is required (YYYY-MM-DD).`, key);
          if (!isRealDay(q[key])) throw new BadRequest(`"${key}" must be a real date as YYYY-MM-DD.`, key);
        }
        if (q.from > q.to) throw new BadRequest('"from" must not be after "to".', 'from');
      }
      if (q.tenant !== undefined && q.partner === undefined) {
        throw new BadRequest('"tenant" needs a "partner".', 'tenant');
      }

      // ---- one parameterised lookup: does the partner exist, and does the tenant belong to it? ----
      if (q.partner !== undefined) {
        const [rows] = await pool.query(
          `SELECT p.id AS partner, t.id AS tenant
           FROM partners p LEFT JOIN tenants t ON t.id = ? AND t.partner_id = p.id
           WHERE p.id = ?`,
          [q.tenant ?? null, q.partner],
        );
        if (rows.length === 0) throw new BadRequest('Unknown partner.', 'partner');
        if (q.tenant !== undefined && rows[0].tenant === null) {
          throw new BadRequest('That tenant does not belong to that partner.', 'tenant');
        }
      }
      next();
    } catch (err) {
      if (err instanceof BadRequest) return res.status(400).json({ error: err.message, field: err.field });
      next(err);
    }
  };
}

module.exports = { filters, isRealDay };
