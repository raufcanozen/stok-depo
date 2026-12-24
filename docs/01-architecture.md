# 01 - Architecture

## Overview

```mermaid
flowchart LR
    B[Browser] -->|HTTPS :8443| N[nginx<br/>web container]
    N -->|static files| B
    N -->|/api| A[NestJS API<br/>api container]
    A -->|Prisma| D[(PostgreSQL 17<br/>db container)]
    A -->|cache, rate limit counters| R[(Redis 7<br/>redis container)]
```

- The browser only talks to nginx, over HTTPS (plain HTTP on port 8080 is redirected). nginx serves the compiled Angular files and forwards requests starting with `/api` to the API. Since everything is served from the same origin, no CORS is needed.
- The API and the database do not expose any ports to the outside.
- In the Docker setup, a one-off `migrate` service applies the migrations before the API starts.
- Redis holds only temporary data: rate limit counters and cached lists. It does not write to disk; all business data is in PostgreSQL. Redis is optional: without `REDIS_URL`, or while Redis is down, the API keeps the counters in its own memory, reads lists directly from the database and keeps working.

## Backend (api/)

The backend is split into NestJS modules; each module has its own controller, service and DTOs.

| Module | Responsibility |
|--------|----------------|
| `auth` | Register, login, token refresh, logout, password change; guards and decorators |
| `users` | User management and password reset (Admin only) |
| `categories`, `warehouses`, `suppliers` | Master data |
| `products` | Products, SKU checks, filters |
| `stock-movements` | Stock movements and the stock ledger |
| `purchase-orders` | Orders and status transition rules |
| `audit` | Audit log |
| `common` | Exception filter, pagination, rate limiting, shared validators |
| `redis` | Optional Redis connection, rate limit counter store, list cache and its invalidation |
| `config` | Environment variable validation |
| `prisma` | Database connection |

### Request pipeline

```
Request
 → helmet (security headers)
 → requestLogger (request id, X-Request-Id header, timing log)
 → ApiThrottlerGuard (general rate limit)
 → JwtAuthGuard (valid token + user still active?)
 → RolesGuard (@Roles check)
 → ValidationPipe (DTO validation and transformation)
 → Controller → Service → Prisma → PostgreSQL
 → AuditInterceptor (records successful changes)
 → AllExceptionsFilter (consistent error response on failure)
```

### Key design decisions

- **Protected by default:** Guards are applied globally. An endpoint is public only when marked with `@Public()`, so a forgotten endpoint never ends up unprotected.
- **Stock ledger (`StockLedgerService`):** The only place that changes stock. Product creation (initial stock), stock in/out, count adjustment and order receipt all go through this service. Every change is written together with a movement record in the same transaction.
- **Concurrency:** Stock is decreased with a conditional update (`stock >= quantity`), so two simultaneous stock-outs cannot drive stock below zero.
- **Order rules (`order-status.policy.ts`):** Which role may set which status, and which transitions are allowed, are defined in a single file.
- **Auth services:** Password handling lives in `PasswordService` and refresh token handling in `RefreshTokenService`. Both `AuthService` and `UsersService` use them.
- **Single source of configuration:** `app.setup.ts` holds the global application setup. Both `main.ts` and the e2e tests use it, so tests run with the real configuration.

## Frontend (web/)

An Angular application using standalone components, signals and zoneless change detection.

| Folder | Contents |
|--------|----------|
| `core/auth` | Session, token-refreshing interceptor, guards, permission map (`permissions.ts`) |
| `core/http` | Shared CRUD service, list page helper, list state synced with the URL |
| `core/export` | CSV import/export; Excel and PDF export (their libraries are loaded only when used) |
| `layout` | Main layout, role-based menu, critical stock alert |
| `pages` | Dashboard, products (with CSV import), product detail, stock movements, purchase orders, categories, warehouses, warehouse detail, suppliers, supplier detail, users |
| `shared` | Page header, search box, export menu, detail page styles, shared pipes |

- **Permissions in one place:** `permissions.ts` defines which role can perform which action. Buttons, menus and route guards all read from it.
- **Session:** When the access token expires, the interceptor silently gets a new one with the refresh token and retries the request.
- **List state:** Page, sorting, search and filters are kept in the URL. Reloading the page or sharing the link opens the same list.
- **Performance:** Pages are lazy-loaded on first visit and then preloaded in the background.
