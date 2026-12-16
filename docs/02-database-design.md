# 02 - Database Design

The project uses PostgreSQL 17 with Prisma 7. The schema is in `api/prisma/schema.prisma` and the migrations are in `api/prisma/migrations/`. Table and column names are `snake_case`; field names in code are `camelCase`.

## Entity relationship diagram

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "sessions"
    users ||--o{ stock_movements : "performs"
    users ||--o{ purchase_orders : "creates"
    users ||--o{ audit_logs : "actions"
    categories ||--o{ products : "contains"
    warehouses ||--o{ products : "stores"
    products ||--o{ stock_movements : "movements"
    products ||--o{ purchase_order_items : "ordered as"
    suppliers ||--o{ purchase_orders : "supplies"
    purchase_orders ||--|{ purchase_order_items : "lines"
    purchase_orders ||--o{ stock_movements : "creates on receipt"
```

## Tables

| Table | Description | Key fields |
|-------|-------------|------------|
| `users` | Users | `email` (unique), `password_hash`, `role`, `is_active` |
| `refresh_tokens` | Sessions | `token_hash` (unique, SHA-256), `expires_at`, `revoked_at` |
| `categories` | Product categories | `name` (unique) |
| `warehouses` | Warehouses | `name` (unique), `location`, `capacity` |
| `suppliers` | Suppliers | `tax_number` (unique), `email`, `phone` |
| `products` | Products | `sku` (unique), `stock`, `critical_stock`, `price`, `category_id`, `warehouse_id` |
| `stock_movements` | Stock movements | `type`, `quantity`, `previous_stock`, `new_stock`, `user_id`, `purchase_order_id` |
| `purchase_orders` | Purchase orders | `order_number` (unique, e.g. `PO-2026-00001`), `status`, `total_amount`, `expected_date`, `received_at` |
| `purchase_order_items` | Order lines | `product_id`, `quantity`, `unit_price` |
| `audit_logs` | Audit log | `user_id`, `request_id`, `method`, `path`, `entity`, `entity_id`, `status_code`, `body`, `ip` |

Every table has `created_at` and (except `audit_logs`) `updated_at` columns, filled automatically by Prisma.

## Enums

| Enum | Values |
|------|--------|
| `Role` | `ADMIN`, `WAREHOUSE_MANAGER`, `STAFF`, `VIEWER` |
| `MovementType` | `IN`, `OUT`, `ADJUSTMENT` |
| `PurchaseOrderStatus` | `PENDING`, `APPROVED`, `RECEIVED`, `CANCELLED` |

## Database constraints

Business rules are enforced in the database as well as in code, so data stays consistent even if the code is bypassed.

| Constraint | Rule |
|------------|------|
| `products_stock_check` | `stock >= 0` |
| `products_critical_stock_check` | `critical_stock >= 0` |
| `products_price_check` | `price >= 0` |
| `stock_movements_quantity_check` | `quantity > 0` |
| `purchase_order_items_quantity_check` | `quantity > 0` |
| `purchase_order_items_unit_price_check` | `unit_price >= 0` |

## Delete behavior

| Relation | Behavior | Meaning |
|----------|----------|---------|
| Category/Warehouse → Product | `RESTRICT` | A category or warehouse with products cannot be deleted (409) |
| Product → Movement, Order line | `RESTRICT` | A product with history cannot be deleted (409) |
| Supplier → Order | `RESTRICT` | A supplier with orders cannot be deleted (409) |
| Order → Line | `CASCADE` | Deleting an order deletes its lines |
| Order → Movement | `SET NULL` | The movement is kept; the order link is cleared |
| User → Refresh token | `CASCADE` | A user's sessions are deleted with the user |

Users are never deleted, only deactivated, so the "who did it" information in movement and order history is preserved.

## Indexes

In addition to unique fields, there are indexes for frequently used filters:
- `products(category_id)`, `products(warehouse_id)`
- `stock_movements(product_id, created_at)`: for the movement history on the product page and the dashboard chart
- `stock_movements(type, created_at)`: for filtering movements by type and date range
- `products(created_at, id)`: for the default product list order (newest first)
- `products(name)` and `products(sku)` as GIN trigram indexes (`pg_trgm`): for "contains" searches (`ILIKE '%...%'`), which a B-tree index cannot serve
- `purchase_orders(status)`, `purchase_orders(supplier_id)`
- `audit_logs(created_at)`, `audit_logs(entity, entity_id)`, `audit_logs(user_id)`

## Migration history

| Migration | Contents |
|-----------|----------|
| `20261109075000_init` | Initial schema |
| `20261112092711_supplier_zorunlu_alanlar` | Supplier email, phone and tax number made required |
| `20261127084348_guvenlik_ve_denetim_kaydi` | CHECK constraints, audit log table, additional indexes |
| `20261215120000_arama_ve_filtre_indeksleri` | `pg_trgm` extension, search and filter indexes (adds indexes only, data is unchanged) |
