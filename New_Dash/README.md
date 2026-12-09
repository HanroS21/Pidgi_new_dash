# Pidgi dashboard

Build an Angular dashboard for Pidgi messaging. A partner is a billing group. It has a name and a list of tenants, and no traffic of its own. Every message total belongs to a tenant. Selecting a partner shows those tenants' figures added together under the partner's name. Selecting a tenant shows that tenant only.

The figures cover 1–23 November 2026. `stat_date` is a calendar day. Use it as stored.

## Import the database

`pidgi_dashboard.sql` creates the database `pidgi_dashboard` and loads it.

```text
mysql -u root -p < pidgi_dashboard.sql
```

From PowerShell:

```text
cmd /c "mysql -u root -p < pidgi_dashboard.sql"
```

This should list Harbour & Co with 3 tenants, Northline Retail with 4, and Brightpath Schools with 3:

```sql
SELECT p.name, COUNT(*) AS tenants
FROM partners p
JOIN tenants t ON t.partner_id = p.id
GROUP BY p.id, p.name;
```

## Tables

| Table | What it holds |
|---|---|
| `partners` | The billing-group name only: Harbour & Co, Northline Retail, Brightpath Schools. No traffic columns |
| `tenants` | Each tenant, linked by `partner_id`, with package name, `package_limit`, and `package_counts` |
| `daily_stats` | One row per tenant, channel, and day. This is the traffic. Reach a partner by joining `tenants.partner_id` |
| `failure_reasons` | Why messages failed. `reason_count` for a day, tenant, and channel adds up to `daily_stats.failed` |
| `recent_messages` | Sixteen sample messages for the list |

`package_counts` is `sms_parts` or `whatsapp_sent`.

`daily_stats.seen` and `billed_parts` are null for SMS seen and for WhatsApp parts.

## Controls

The page opens with Harbour & Co selected and no tenant selected. The widgets show Harbour Clinic, Harbour Pharmacy, and City Ward Dental added together.

- Partner, one at a time: Harbour & Co, Northline Retail, Brightpath Schools. Selecting one sums the tenants linked to that partner.
- Tenant: blank, or one tenant of the selected partner. Blank keeps the partner sum. A chosen tenant replaces that sum with that tenant's rows.
- Channel: All, SMS, WhatsApp.
- Period: 1–23 Nov 2026, 10–23 Nov, 17–23 Nov.

Changing the partner clears the tenant selection, lists only the new partner's tenants, and recalculates every widget from those tenants.

## Widgets

Every widget reads tenant rows for the selected partner, then keeps one tenant when one is selected. Channel and period apply on top of that.

1. Summary cards for SMS and WhatsApp: sent, delivered, delivery rate. SMS also shows billed parts. WhatsApp also shows seen.
2. A daily chart, one point per day in the period. SMS and WhatsApp are separate series. A day with no traffic is 0.
3. A tenant breakdown: tenant name, SMS sent, WhatsApp sent, delivery rate. With no tenant selected, one row per tenant in the partner. With a tenant selected, that tenant's row.
4. Package usage against `package_limit`. For `sms_parts`, usage is the sum of SMS `billed_parts`. For `whatsapp_sent`, usage is the sum of WhatsApp `sent`. Show one row per tenant in view. A tenant over the limit stays over the limit.
5. The five failure reasons with the highest `reason_count`. Label each as `STATUS: reason`.
6. The eight newest matching rows from `recent_messages`: time, tenant, channel, template, recipient, status. SMS rows also show parts and encoding.

## Calculations

- Delivery rate is `delivered / sent`, to one decimal. Sent of 0 is 0%.
- WhatsApp seen rate is `seen / delivered`.
- SMS billed parts are `billed_parts`. That figure can be higher than `sent`.
- Format counts with `en-ZA` (`19 048`) and rates as `96.7%`.

The partner figure is this sum of tenant rows. `daily_stats` has no partner column. For one tenant, add `AND t.id = 'city-ward-dental'`.

```sql
SELECT d.channel,
       SUM(d.sent) AS sent,
       SUM(d.delivered) AS delivered,
       SUM(d.billed_parts) AS billed_parts,
       SUM(d.seen) AS seen
FROM daily_stats d
JOIN tenants t ON t.id = d.tenant_id
WHERE t.partner_id = 'harbour'
  AND d.stat_date BETWEEN '2026-11-01' AND '2026-11-23'
GROUP BY d.channel;
```

## Check figures

Full period, both channels, no tenant selected. Each block is the sum of the tenants named under that partner.

Harbour & Co (Harbour Clinic, Harbour Pharmacy, City Ward Dental):

| | SMS | WhatsApp |
|---|---:|---:|
| Sent | 19 048 | 9 314 |
| Delivered | 18 424 | 8 952 |
| Delivery rate | 96.7% | 96.1% |
| Billed parts | 20 595 | — |
| Seen | — | 7 528 |

Northline Retail (Northline Stores, Northline Online, Parcel Desk, Northline Pop-up):

| | SMS | WhatsApp |
|---|---:|---:|
| Sent | 74 818 | 27 168 |
| Delivered | 65 901 | 25 647 |
| Delivery rate | 88.1% | 94.4% |
| Billed parts | 81 999 | — |
| Seen | — | 21 225 |

Brightpath Schools (Brightpath High, Brightpath Primary, Brightpath Sports):

| | SMS | WhatsApp |
|---|---:|---:|
| Sent | 11 834 | 20 318 |
| Delivered | 10 810 | 19 636 |
| Delivery rate | 91.3% | 96.6% |
| Billed parts | 13 283 | — |
| Seen | — | 17 682 |

City Ward Dental, SMS, 17–23 November: sent 221, delivered 208, billed parts 226, delivery rate 94.1%.

## Build order

1. Import the database and run the Harbour & Co query until the cards can show those totals.
2. Add the partner and tenant controls. Selecting a partner sums that partner's tenants. Selecting a tenant shows that tenant.
3. Add channel and period. The cards follow.
4. Add the chart, the tenant breakdown, package usage, the failure reasons, and the message list.

The dashboard is done when selecting a partner shows the combined traffic of its tenants under that partner's name, and selecting a tenant shows only that tenant.

## Quick start for a fresh clone

You need Node.js and MySQL running locally. The Angular CLI does not need to be installed globally.

1. Import the database: `cmd /c "mysql -u root -p < pidgi_dashboard.sql"` (see above).
2. In `pidgi-dashboard/api`, copy `.env.example` to `.env` and fill in `DB_PASSWORD` (your MySQL root password), `DASH_USER`, `DASH_PASSWORD` and `DASH_SECRET`.
3. Terminal one: `cd pidgi-dashboard/api`, then `npm install`, then `npm start`.
4. Terminal two: `cd pidgi-dashboard`, then `npm install`, then `npx ng serve`.
5. Open http://localhost:4200 and sign in with the `DASH_USER` and `DASH_PASSWORD` you chose.

The details are below.

## Running the app

The Angular app is in `pidgi-dashboard/`. It reads from a small API in `pidgi-dashboard/api/`, which queries MySQL. The dashboard sits behind a login page.

First copy `pidgi-dashboard/api/.env.example` to `pidgi-dashboard/api/.env` and fill in `DB_PASSWORD` (your MySQL root password), `DASH_USER`, `DASH_PASSWORD` and `DASH_SECRET`. The `.env` file is gitignored. You sign in with `DASH_USER` and `DASH_PASSWORD`.

`DASH_SECRET` is required, at least 32 characters, and must stay the same between restarts. It signs the login tokens. The API refuses to start without it, because a secret invented at each start would silently sign everyone out on every restart. Make one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

```text
cd pidgi-dashboard/api
npm install
npm start
```

In a second terminal:

```text
cd pidgi-dashboard
npm install
npx ng serve
```

Open http://localhost:4200 and sign in. The API listens on port 3001 and reads `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` from the environment or `api/.env`.

How the login works: `POST /api/login` checks the username and password and returns a signed token that expires after 8 hours. Every other `/api` route needs that token, and the app sends it for you. Failed logins are throttled per IP. The token lives in session storage, so closing the tab signs you out.

Decisions where the brief was open:
- Package usage always counts the package's own channel (SMS billed parts or WhatsApp sent) over the chosen period, so the channel control does not zero it. It is not capped at 100%.
- Recent messages are sorted by `sent_at` (the rows are not stored in time order) and filtered by partner, tenant, channel and period.
- Tenant breakdown and failure reasons follow partner, tenant, channel and period.
- The WhatsApp card also shows the seen rate, `seen / delivered`.

## Extras beyond the brief

These sit on top of the six widgets and do not change any of their figures.

- **Previous-period comparison.** Each summary card shows the change in delivery rate (in points) and in average daily volume against the same number of days directly before the chosen period. Data starts on 1 Nov, so 1–23 Nov has nothing earlier to compare, and 10–23 Nov compares with 1–9 Nov and is labelled partial. Volume is compared per day so the partial window stays fair.
- **Day drill-down.** Click a day on the chart (or focus it and press Enter) to open a panel with that day's channel totals, tenants, top failure reason and failure reasons. It follows the partner, tenant and channel selection. Use the Previous and Next buttons to step through days, and Esc to close.
- **Export.** CSV buttons on the tenant breakdown and package usage download the current view with the partner, tenant, channel and period written at the top. "Export PDF" opens the browser's print dialog, where you choose Save as PDF. The print layout is always light and hides the controls.
- **Dark mode.** The sun and moon button switches theme. The first visit follows the system setting, and the choice is remembered.
- **Furthest over its package.** A read-only chart of the tenant furthest over its package, with the day its running usage first went above the limit. It follows the partner, tenant and period, and like package usage it ignores the channel filter. See the query note below.

### Query note: furthest over its package (`GET /api/overage`)

One query with MySQL 8 window functions:

1. `daily`: one row per tenant per day, with that day's usage counted the way package usage counts it (SMS billed parts for SMS packages, WhatsApp sent for WhatsApp packages).
2. `running`: adds a running total per tenant, `SUM(used) OVER (PARTITION BY tenant ORDER BY day)`.
3. `summary`: adds each tenant's final total and the first day its running total was above its limit, `MIN(CASE WHEN cum > limit THEN day END) OVER (PARTITION BY tenant)`.
4. `ranked`: ranks tenants by how far over they are as a share of their own limit, so a small package 50% over beats a large one 5% over. With nobody over, rank 1 is the closest to its limit and the chart says so.

The crossing day is within the chosen period, because usage is per period everywhere in this dashboard. Run the 1–23 Nov period to see a package over its whole month.

## Failure and validation behaviour

- **The widgets say when something is wrong.** Each widget shows a loading placeholder while it waits. If the API is down it says "Can't reach the server" and offers Try again, and one click retries everything that failed. If the token has expired (a 401) the page stays up, shows a "Your session has expired" bar, and offers Sign in again, which returns to the login page with an explanation.
- **Bad requests are refused with a 400.** The API checks the partner, tenant, channel and dates before any figures are queried. A channel that is not `sms` or `whatsapp`, a date that is not a real `YYYY-MM-DD` day, `from` after `to`, a repeated or unknown parameter, and a malformed id are refused before MySQL is touched. An unknown partner, or a tenant that belongs to a different partner, costs one lookup and is then refused. Queries are parameterised as well.

## Tests

Both suites lock the README's check figures.

```text
cd pidgi-dashboard/api
npm test
```

The API tests run the real app against the real `pidgi_dashboard` database, so import `pidgi_dashboard.sql` and set `DB_PASSWORD` first. They check every README check figure, including Harbour SMS at 19 048 sent and 96.7%, and City Ward Dental SMS for 17–23 Nov at 221 sent, 208 delivered, 226 billed parts and 94.1%. They also check that a partner equals the sum of its tenants, the 400s, the secret rules and the overage query against an independent calculation.

```text
cd pidgi-dashboard
npm test
```

The Angular tests check what the screen shows for those figures, the number formatting, the loading and error states, and the token handling.

## About the login token

The browser keeps the login token in session storage, so closing the tab signs you out and it lasts at most 8 hours. The trade-off is that any script running on the page can read it. That is why the app uses no `innerHTML` or sanitiser bypass, loads no third-party scripts, and has only Angular and rxjs as runtime dependencies. An `HttpOnly` cookie would hide the token from scripts, but it would then be sent automatically with any request to the API, which brings its own protection to build (SameSite and an anti-forgery token). Moving to cookies is the next step if this goes beyond a demo.
