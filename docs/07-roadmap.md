# 07 - Roadmap

The project was developed following a 32-day plan.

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

## Future work

| Item | Description |
|------|-------------|
| CI | GitHub Actions running tests and builds on every push |
| Forgot password by email and email verification | Self-service reset with single-use links sent by email (today an Admin resets passwords) |
| Two-factor authentication (2FA) | Especially for Admin accounts |
| Multi-warehouse stock | Stock of the same product in several warehouses and transfers between them |
| Notifications | Email or in-app alerts for critical stock |
| Bulk import | Importing products from Excel/CSV |
| Audit log screen | Search and filter page for `audit_logs` |
| Reports | Periodic stock, order and supplier reports; PDF/Excel export |
| httpOnly cookie sessions | Storing tokens in cookies instead of `localStorage` |
| HTTPS | TLS certificate for nginx (e.g. Let's Encrypt) |
