# 06 - Testing

## Test types

| Type | Command (in `api/`) | Count | What it covers |
|------|---------------------|:-----:|----------------|
| Unit | `npm test` | 1 | App controller |
| Integration | `npm run test:int` | 17 | Stock and order services against a real database |
| E2E | `npm run test:e2e` | 200 | The application over HTTP, end to end |

| Type | Command (in `web/`) | Count | What it covers |
|------|---------------------|:-----:|----------------|
| Unit | `npm test` | 1 | App component |

## Test database

Integration and e2e tests use a **separate** database (`stok_depo_test`) defined in `api/.env.test`:

- Migrations are applied to this database automatically before the tests start.
- Each test creates its own data and cleans the database; the main database is never touched.
- If the database name does not contain `_test`, the tests refuse to start. This prevents the main data from being wiped by mistake.

The development database must be running (`docker compose up -d`).

## E2E test files

| File | Coverage |
|------|----------|
| `roles.e2e-spec.ts` | Expected response of every role for every protected endpoint (permission matrix) |
| `auth-security.e2e-spec.ts` | Deactivated user's token, role changes taking effect immediately, same response for unregistered emails, 72-byte password limit |
| `passwords.e2e-spec.ts` | Password change (wrong current password, same password, password rules, old sessions closed) and Admin password reset (sessions closed, not written to the audit log, no self-reset, unknown user) |
| `pagination.e2e-spec.ts` | No repeated or missing records across pages when values are equal |
| `app.e2e-spec.ts` | Application startup |

## Integration tests

| File | Coverage |
|------|----------|
| `stock-movements.service.int-spec.ts` | Stock in/out, negative stock prevention, count adjustment, concurrent stock-outs, Staff not allowed to adjust |
| `purchase-orders.service.int-spec.ts` | Order number and total, status transitions, stock in on receipt, stock increased only once on concurrent receipts, transaction rollback on failure |

## Continuous integration

`.github/workflows/ci.yml` runs on every push to `main` and on every pull request, in two parallel jobs:

| Job | Steps |
|-----|-------|
| API | PostgreSQL 17 service (on port 5433, matching `api/.env.test`), `npm ci`, Prisma client generation, lint, build, unit, integration and e2e tests |
| Web | `npm ci`, production build, unit tests |

Results are shown in the repository's **Actions** tab and in the badge at the top of the README. Redis is not needed: without `REDIS_URL` the API keeps its counters in memory.

## End-to-end manual checklist

The following were verified in the browser:

**UI**
- [x] Login with all four roles; each role only sees the menus and buttons it is allowed to use
- [x] A non-admin user opening `/users` is redirected to the dashboard
- [x] No console errors on any page
- [x] Stock in from the product page; stock and movement table update immediately
- [x] Session is kept after a page reload
- [x] No horizontal scrolling at phone width
- [x] The bell in the header shows how many products are at or below critical stock; the count updates right after a stock movement and the list opens the product
- [x] Supplier detail shows contact details, order summary and the supplier's orders; warehouse detail shows occupancy (total stock / capacity), stock value and the warehouse's products
- [x] Products, stock movements and a warehouse's products are exported as Excel, PDF and CSV; Turkish characters are correct in all three
- [x] An action that would exceed a warehouse's capacity asks for confirmation; "Vazgeç" sends nothing. Lowering a capacity below the current stock asks too
- [x] CSV import reads Turkish thousand separators (`1.000` → 1000) and decimals (`1.250,50`, `12.5`)

**Business flows**
- [x] Creating a product records the initial stock as a movement
- [x] Products are imported from a CSV file: rows are checked before sending, each valid row is created with the existing endpoint, errors (e.g. an existing SKU) are shown per row and can be downloaded
- [x] Duplicate SKU returns 409, negative price returns 400
- [x] Taking out more than the available stock is rejected
- [x] Order: create → approve → receive; stock increases on receipt
- [x] Statuses cannot be skipped; a received order cannot be cancelled
- [x] A category with products cannot be deleted
- [x] Deleting a product or supplier with history archives it: it leaves the lists, its movements and orders keep its name, and its SKU or tax number can be reused; one in an open order cannot be deleted

**Session and security**
- [x] Reusing a refresh token revokes all sessions
- [x] A deactivated user's token becomes invalid immediately
- [x] The refresh token is invalid after logout
- [x] Admin resets a user's password; the old password stops working and the user logs in with the new one
- [x] A user changes their own password; a wrong current password and a mismatched confirmation are rejected; the user is logged out and logs in with the new password
- [x] Rate limiting uses the real client IP; a spoofed `X-Forwarded-For` has no effect
- [x] No passwords or tokens in the audit log

**Docker**
- [x] `./start.sh` on a fresh setup: secret generation, certificate, migrations, sample data and working login
- [x] HTTP redirects to HTTPS; the application, API and Swagger work over HTTPS
- [x] `./start.sh` on an existing setup keeps all data and the existing certificate
- [x] Backup and restore
- [x] The API shuts down cleanly with `docker compose stop`
