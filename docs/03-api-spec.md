# 03 - API Specification

- **Base URL:** `/api` (`https://localhost:8443/api` with Docker, `http://localhost:3000/api` in development)
- **Swagger:** `/api/docs`. All request/response schemas, examples and a "try it out" screen are there.
- **Authentication:** Every request except `@Public` endpoints requires an `Authorization: Bearer <accessToken>` header.

## Endpoints

Abbreviations: **A** = ADMIN, **M** = WAREHOUSE_MANAGER, **S** = STAFF, **V** = VIEWER, **All** = any logged-in role.

### General

| Method | Path | Access | Description |
|--------|------|--------|-------------|
| GET | `/api` | Public | Liveness check |
| GET | `/api/health` | Public | Health check (including database connection) |

### Authentication

| Method | Path | Access | Description |
|--------|------|--------|-------------|
| POST | `/api/auth/register` | Public | Register (with the VIEWER role) |
| POST | `/api/auth/login` | Public | Login; returns `accessToken` and `refreshToken` |
| POST | `/api/auth/refresh-token` | Public | New token pair (the old refresh token becomes invalid) |
| POST | `/api/auth/logout` | Public | Revokes the given refresh token |
| GET | `/api/auth/me` | All | Current user's details |
| POST | `/api/auth/change-password` | All | Change own password (`currentPassword`, `newPassword`); all of the user's sessions are closed |

### Users

| Method | Path | Access |
|--------|------|--------|
| GET | `/api/users` | A |
| GET | `/api/users/:id` | A |
| POST | `/api/users` | A |
| PATCH | `/api/users/:id` | A |
| POST | `/api/users/:id/reset-password` | A |

`reset-password` sets a new password (`newPassword`) for a user who forgot theirs and closes all of that user's sessions. An Admin cannot reset their own password this way; they use `change-password` with their current password.

### Categories, Warehouses, Suppliers, Products

All four follow the same pattern (`:resource` = `categories`, `warehouses`, `suppliers`, `products`):

| Method | Path | Access |
|--------|------|--------|
| GET | `/api/:resource` | All |
| GET | `/api/:resource/:id` | All |
| POST | `/api/:resource` | A, M |
| PUT | `/api/:resource/:id` | A, M |
| DELETE | `/api/:resource/:id` | A |

### Product stock

| Method | Path | Access | Description |
|--------|------|--------|-------------|
| GET | `/api/products/:id/stock` | All | Current stock and critical level |
| POST | `/api/products/:id/stock/increase` | A, M, S | Stock in |
| POST | `/api/products/:id/stock/decrease` | A, M, S | Stock out |

### Stock movements

| Method | Path | Access | Description |
|--------|------|--------|-------------|
| GET | `/api/stock-movements` | All | List of movements |
| GET | `/api/stock-movements/:id` | All | Movement details |
| POST | `/api/stock-movements` | A, M, S | `IN`, `OUT` or `ADJUSTMENT` (ADJUSTMENT only A, M) |

For `ADJUSTMENT` (stock count), `quantity` is the actual counted stock; the system calculates the difference.

### Purchase orders

| Method | Path | Access | Description |
|--------|------|--------|-------------|
| GET | `/api/purchase-orders` | All | List of orders |
| GET | `/api/purchase-orders/:id` | All | Order details with lines |
| POST | `/api/purchase-orders` | A, M | Create a multi-line order |
| PUT | `/api/purchase-orders/:id/status` | A, M, S | Change status (S may only set `RECEIVED`) |

**Status transitions:**

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> APPROVED
    PENDING --> CANCELLED
    APPROVED --> RECEIVED
    APPROVED --> CANCELLED
    RECEIVED --> [*]
    CANCELLED --> [*]
```

When an order becomes `RECEIVED`, an `IN` movement is written for each line. This happens in a single transaction: if one line fails, none are applied.

## List endpoints

Common query parameters:

| Parameter | Description | Default |
|-----------|-------------|---------|
| `page` | Page number (starts at 1) | 1 |
| `limit` | Records per page (1–100) | 10 |
| `search` | Text search (max 100 characters) | — |
| `sortBy` | Sort field | per module |
| `order` | `asc` or `desc` | per module |

Module-specific filters and sort fields:

| Resource | Filters | `sortBy` values |
|----------|---------|-----------------|
| Products | `categoryId`, `warehouseId`, `lowStock` | `id`, `name`, `sku`, `price`, `stock`, `createdAt` |
| Stock movements | `productId`, `type`, `startDate`, `endDate` | `id`, `quantity`, `createdAt` |
| Purchase orders | `status`, `supplierId` | `id`, `createdAt`, `totalAmount`, `expectedDate` |
| Users | `role`, `isActive` | `id`, `name`, `email`, `createdAt` |
| Categories | — | `id`, `name`, `createdAt` |
| Warehouses | — | `id`, `name`, `capacity`, `createdAt` |
| Suppliers | — | `id`, `name`, `createdAt` |

Response format:

```json
{
  "data": [ ... ],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 42,
    "totalPages": 5,
    "hasNextPage": true,
    "hasPrevPage": false
  }
}
```

`id` is added to every sort as a tie-breaker, so records with equal values are never skipped or repeated across pages.

## Error responses

All errors share the same format. Messages are in Turkish:

```json
{
  "statusCode": 409,
  "error": "Conflict",
  "message": "Yetersiz stok: mevcut 10, çıkarılmak istenen 999",
  "timestamp": "2026-12-07T10:15:00.000Z",
  "path": "/api/products/6/stock/decrease"
}
```

(The message above means "Insufficient stock: available 10, requested 999".)

| Code | When |
|------|------|
| 400 | Validation error, CHECK constraint violation |
| 401 | Missing, expired or invalid token, or inactive user |
| 403 | The role is not allowed to perform this action |
| 404 | Record or route not found |
| 409 | Unique field conflict (e.g. duplicate SKU), deleting data that has related records, insufficient stock, invalid order status transition |
| 413 | Request body larger than 100 KB |
| 429 | Rate limit exceeded |
| 503 | Database unreachable, no free database connection in time, or a query took too long |

For validation errors, `message` may be an array (one message per field).

Every response includes an `X-Request-Id` header. Including this value when reporting a problem makes the related log line and audit record easy to find.
