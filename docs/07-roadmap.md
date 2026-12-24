# 07 - Roadmap

The project was developed following a 32-day plan, followed by a shorter improvement plan (M10 and M11).

## Completed milestones

| Milestone | Scope | Status |
|-----------|-------|--------|
| **M1 - Foundation** | NestJS project, PostgreSQL (Docker), Prisma schema and initial migration, global exception filter, ValidationPipe, Swagger, seed | Done |
| **M2 - Authentication and users** | Register, login, JWT, refresh token rotation, logout, `/auth/me`, role guard, user management, password change and Admin password reset | Done |
| **M3 - Master data** | Shared pagination; CRUD for categories, warehouses, suppliers and products; SKU checks; product filters and delete rules | Done |
| **M4 - Stock movements** | Stock in/out (transactions, negative stock prevention), movement list and filters, stock count adjustment | Done |
| **M5 - Purchase orders** | Multi-line orders, status workflow, automatic stock in on receipt | Done |
| **M6 - Testing and hardening** | Integration and role-based e2e tests, database constraints, audit log, rate limiting, security headers, stable pagination, error messages | Done |
| **M7 - Frontend** | Main layout and role-based menu; pages for categories, warehouses, suppliers, products, product detail, stock movements, orders and users | Done |
| **M8 - Dashboard and improvements** | Summary figures, critical stock, stock value, 14-day chart, CSV export, URL-synced lists, SOLID refactoring | Done |
| **M9 - Deployment and documentation** | API and web Docker images, nginx, one-command setup, backup script, end-to-end check, documentation | Done |
| **M10 - Performance** | Performance test data and load test, search and filter indexes, connection pool settings, Redis for rate limit counters and list caching | Done |
| **M11 - Delivery and features** | GitHub Actions CI; HTTPS with a self-signed certificate; in-app critical stock alert; bulk product import from CSV; archiving products and suppliers with history; supplier and warehouse detail pages (occupancy); Excel and PDF export | Done |

## Future work

| Item | Description |
|------|-------------|
| Forgot password by email and email verification | Self-service reset with single-use links sent by email (today an Admin resets passwords) |
| Two-factor authentication (2FA) | Especially for Admin accounts |
| Multi-warehouse stock | Stock of the same product in several warehouses and transfers between them |
| Email notifications | Emailing critical stock alerts (the in-app alert already exists) |
| Bulk import from Excel | Reading `.xlsx` files directly (CSV import already exists) |
| Audit log screen | Search and filter page for `audit_logs` |
| Scheduled reports | Periodic stock, order and supplier reports sent automatically (lists can already be exported as Excel, PDF and CSV) |
| httpOnly cookie sessions | Storing tokens in cookies instead of `localStorage` |
| Trusted certificate | A certificate from a certificate authority (e.g. Let's Encrypt) for a public domain; HTTPS currently uses a self-signed certificate |
