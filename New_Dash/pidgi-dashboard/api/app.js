// The Express app, built from a database pool so tests can run it in-process.
const express = require('express');
const cors = require('cors');
const { loginHandler, requireAuth } = require('./auth');
const { filters } = require('./validate');

function createApp(pool) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const check = filters(pool); // partner, optional tenant and channel, from and to

  app.post('/api/login', loginHandler);
  app.use('/api', requireAuth); // everything below needs a valid token

  app.get('/api/partners', async (_req, res) => {
    const [rows] = await pool.query('SELECT id, name FROM partners ORDER BY name');
    res.json(rows);
  });

  app.get('/api/tenants', filters(pool, { partner: 'optional', period: false }), async (req, res) => {
    const { partner } = req.query;
    const [rows] = await pool.query(
      `SELECT id, partner_id AS partnerId, name, package_name AS packageName,
              package_limit AS packageLimit, package_counts AS packageCounts
       FROM tenants WHERE (? IS NULL OR partner_id = ?) ORDER BY name`,
      [partner ?? null, partner ?? null],
    );
    res.json(rows);
  });

  // Summary cards: tenant rows for the partner, optionally one tenant, then channel + period.
  app.get('/api/summary', check, async (req, res) => {
    const { partner, tenant, channel, from, to } = req.query;
    const [rows] = await pool.query(
      `SELECT d.channel,
              SUM(d.sent) AS sent,
              SUM(d.delivered) AS delivered,
              SUM(d.billed_parts) AS billedParts,
              SUM(d.seen) AS seen
       FROM daily_stats d
       JOIN tenants t ON t.id = d.tenant_id
       WHERE t.partner_id = ?
         AND (? IS NULL OR t.id = ?)
         AND (? IS NULL OR d.channel = ?)
         AND d.stat_date BETWEEN ? AND ?
       GROUP BY d.channel`,
      [partner, tenant ?? null, tenant ?? null, channel ?? null, channel ?? null, from, to],
    );
    res.json(rows.map((r) => ({
      channel: r.channel,
      sent: Number(r.sent),
      delivered: Number(r.delivered),
      billedParts: r.billedParts === null ? null : Number(r.billedParts),
      seen: r.seen === null ? null : Number(r.seen),
    })));
  });

  // Shared filter: partner's tenants, optional tenant, optional channel, period on `dateCol`.
  function where(q, alias, dateCol, { useChannel = true, usePeriod = true } = {}) {
    const sql = [`t.partner_id = ?`, `(? IS NULL OR t.id = ?)`];
    const args = [q.partner, q.tenant ?? null, q.tenant ?? null];
    if (useChannel) { sql.push(`(? IS NULL OR ${alias}.channel = ?)`); args.push(q.channel ?? null, q.channel ?? null); }
    if (usePeriod) { sql.push(`${dateCol} BETWEEN ? AND ?`); args.push(q.from, q.to); }
    return { sql: sql.join(' AND '), args };
  }
  const num = (v) => (v === null || v === undefined ? null : Number(v));

  // Widget 2: one row per day per channel; the client fills missing days with 0.
  app.get('/api/daily', check, async (req, res) => {
    const w = where(req.query, 'd', 'd.stat_date');
    const [rows] = await pool.query(
      `SELECT d.stat_date AS date, d.channel, SUM(d.sent) AS sent
       FROM daily_stats d JOIN tenants t ON t.id = d.tenant_id
       WHERE ${w.sql} GROUP BY d.stat_date, d.channel ORDER BY d.stat_date`, w.args);
    res.json(rows.map((r) => ({ date: r.date, channel: r.channel, sent: Number(r.sent) })));
  });

  // Widget 3: one row per tenant in view.
  app.get('/api/breakdown', check, async (req, res) => {
    const [rows] = await pool.query(
      `SELECT t.id, t.name,
              COALESCE(SUM(CASE WHEN d.channel='sms' THEN d.sent END),0) AS smsSent,
              COALESCE(SUM(CASE WHEN d.channel='whatsapp' THEN d.sent END),0) AS whatsappSent,
              COALESCE(SUM(d.sent),0) AS sent, COALESCE(SUM(d.delivered),0) AS delivered
       FROM tenants t
       LEFT JOIN daily_stats d ON d.tenant_id = t.id
            AND d.stat_date BETWEEN ? AND ? AND (? IS NULL OR d.channel = ?)
       WHERE t.partner_id = ? AND (? IS NULL OR t.id = ?)
       GROUP BY t.id, t.name ORDER BY t.name`,
      [req.query.from, req.query.to, req.query.channel ?? null, req.query.channel ?? null,
       req.query.partner, req.query.tenant ?? null, req.query.tenant ?? null]);
    res.json(rows.map((r) => ({ id: r.id, name: r.name, smsSent: Number(r.smsSent),
      whatsappSent: Number(r.whatsappSent), sent: Number(r.sent), delivered: Number(r.delivered) })));
  });

  // Widget 4: usage counts the package's own channel (sms billed_parts / whatsapp sent) over the period.
  app.get('/api/usage', check, async (req, res) => {
    const q = req.query;
    const [rows] = await pool.query(
      `SELECT t.id, t.name, t.package_name AS packageName, t.package_limit AS packageLimit,
              t.package_counts AS packageCounts,
              COALESCE(SUM(CASE WHEN t.package_counts='sms_parts' AND d.channel='sms' THEN d.billed_parts
                                WHEN t.package_counts='whatsapp_sent' AND d.channel='whatsapp' THEN d.sent END),0) AS used
       FROM tenants t
       LEFT JOIN daily_stats d ON d.tenant_id = t.id AND d.stat_date BETWEEN ? AND ?
       WHERE t.partner_id = ? AND (? IS NULL OR t.id = ?)
       GROUP BY t.id, t.name, t.package_name, t.package_limit, t.package_counts ORDER BY t.name`,
      [q.from, q.to, q.partner, q.tenant ?? null, q.tenant ?? null]);
    res.json(rows.map((r) => ({ ...r, packageLimit: Number(r.packageLimit), used: Number(r.used) })));
  });

  // Widget 5: top five reasons by summed reason_count.
  app.get('/api/failures', check, async (req, res) => {
    const w = where(req.query, 'f', 'f.stat_date');
    const [rows] = await pool.query(
      `SELECT f.status, f.reason, SUM(f.reason_count) AS count
       FROM failure_reasons f JOIN tenants t ON t.id = f.tenant_id
       WHERE ${w.sql} GROUP BY f.status, f.reason
       ORDER BY count DESC, f.status, f.reason LIMIT 5`, w.args);
    res.json(rows.map((r) => ({ label: `${r.status}: ${r.reason}`, count: Number(r.count) })));
  });

  // Widget 6: eight newest matching messages (sent_at is not stored in order, so sort).
  app.get('/api/messages', check, async (req, res) => {
    const w = where(req.query, 'm', 'DATE(m.sent_at)');
    const [rows] = await pool.query(
      `SELECT m.id, m.sent_at AS sentAt, t.name AS tenant, m.channel, m.template_name AS template,
              m.recipient, m.status, m.parts, m.encoding
       FROM recent_messages m JOIN tenants t ON t.id = m.tenant_id
       WHERE ${w.sql} ORDER BY m.sent_at DESC LIMIT 8`, w.args);
    res.json(rows.map((r) => ({ ...r, parts: num(r.parts) })));
  });

  // Furthest over its package, and the day it crossed the limit.
  //
  // How the query works (MySQL 8 window functions):
  //   daily    one row per tenant per day: usage that day, counted the same way as /api/usage
  //            (SMS tenants count SMS billed_parts, WhatsApp tenants count WhatsApp sent).
  //   running  adds a running total per tenant, in date order:  SUM(used) OVER (PARTITION BY tenant ORDER BY day)
  //   summary  adds each tenant's final total, and the first day its running total was above its
  //            limit:  MIN(CASE WHEN cum > limit THEN day END) OVER (PARTITION BY tenant)
  //   ranked   ranks tenants by how far over they are, as a share of their own limit, so a small
  //            package 50% over beats a large one 5% over. A tenant under its limit still ranks,
  //            so with nothing over, rank 1 is simply the closest to its limit.
  // The channel filter is ignored here, as in /api/usage: a package counts its own channel.
  app.get('/api/overage', check, async (req, res) => {
    const q = req.query;
    const [rows] = await pool.query(
      `WITH daily AS (
         SELECT t.id, t.name, t.package_name, t.package_counts, t.package_limit AS lim, d.stat_date,
                SUM(CASE WHEN t.package_counts = 'sms_parts' AND d.channel = 'sms' THEN d.billed_parts
                         WHEN t.package_counts = 'whatsapp_sent' AND d.channel = 'whatsapp' THEN d.sent
                         ELSE 0 END) AS used
         FROM tenants t JOIN daily_stats d ON d.tenant_id = t.id
         WHERE t.partner_id = ? AND (? IS NULL OR t.id = ?) AND d.stat_date BETWEEN ? AND ?
         GROUP BY t.id, t.name, t.package_name, t.package_counts, t.package_limit, d.stat_date
       ),
       running AS (
         SELECT daily.*, SUM(used) OVER (PARTITION BY id ORDER BY stat_date) AS cum FROM daily
       ),
       summary AS (
         SELECT running.*,
                MAX(cum) OVER (PARTITION BY id) AS total,
                MIN(CASE WHEN cum > lim THEN stat_date END) OVER (PARTITION BY id) AS crossed_on
         FROM running
       ),
       ranked AS (
         SELECT summary.*, DENSE_RANK() OVER (ORDER BY (total - lim) / lim DESC, id) AS rnk FROM summary
       )
       SELECT * FROM ranked ORDER BY rnk, stat_date`,
      [q.partner, q.tenant ?? null, q.tenant ?? null, q.from, q.to],
    );

    const byTenant = new Map();
    for (const r of rows) {
      if (!byTenant.has(r.id)) {
        const limit = Number(r.lim);
        const used = Number(r.total);
        byTenant.set(r.id, {
          id: r.id, name: r.name, packageName: r.package_name, packageCounts: r.package_counts,
          limit, used, overBy: Math.max(0, used - limit),
          overPct: limit ? Math.round(((used - limit) / limit) * 1000) / 10 : 0,
          usedPct: limit ? Math.round((used / limit) * 1000) / 10 : 0,
          crossedOn: r.crossed_on ?? null, series: [],
        });
      }
      byTenant.get(r.id).series.push({ date: r.stat_date, cumulative: Number(r.cum) });
    }
    const tenants = [...byTenant.values()]; // already in rank order
    const top = tenants[0] ?? null;
    res.json({
      top: top && { ...top, over: top.used > top.limit },
      tenants: tenants.map(({ series, ...t }) => t),
    });
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal error' });
  });

  return app;
}

module.exports = { createApp };
