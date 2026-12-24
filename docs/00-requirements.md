# 00 - Requirements

This document describes what the system does and the rules it enforces. Every requirement listed here is implemented; the [out of scope](#7-out-of-scope) section lists what was deliberately left out.

## 1. System Overview

A web application for a company that keeps products in one or more warehouses. It records products and their stock, every stock change with who made it, and purchase orders from suppliers. Users have one of four roles, and each role can only perform its own actions.

**Goals**
- Stock figures are always correct and can never go negative.
- Every stock change is traceable: what changed, by how much, when, by whom and why.
- Low stock is visible early.
- The application can be installed on another machine with a single command.

---

## 2. User Roles

### 2.1 Admin (`ADMIN`)
- Everything a Warehouse Manager can do
- Delete categories, warehouses, suppliers and products
- Manage users: create, change role, deactivate

### 2.2 Warehouse Manager (`WAREHOUSE_MANAGER`)
- Create and update categories, warehouses, suppliers and products
- Stock in, stock out and stock count adjustment
- Create, approve, cancel and receive purchase orders

### 2.3 Staff (`STAFF`)
- Stock in and stock out
- Receive approved purchase orders
- Cannot adjust stock counts or approve orders

### 2.4 Viewer (`VIEWER`)
- Read-only access to all lists, details and the dashboard
- Export lists (Excel, PDF, CSV)

Self-registration creates a `VIEWER` account; only an Admin can give a higher role.

---

## 3. Functional Requirements

### 3.1 Authentication

| ID | Requirement |
|----|-------------|
| FR-AUTH-1 | Users log in with email and password and receive an access token and a refresh token. |
| FR-AUTH-2 | Passwords are 8–72 characters (max 72 bytes) and contain at least one letter and one digit. |
| FR-AUTH-3 | The access token is valid for 15 minutes; the UI renews it automatically with the refresh token. |
| FR-AUTH-4 | A refresh token can be used only once. Reusing a token revokes all of the user's sessions. |
| FR-AUTH-5 | Logging out revokes the refresh token. |
| FR-AUTH-6 | Inactive users cannot log in, and their existing tokens stop working immediately. |
| FR-AUTH-7 | A wrong password and an unregistered email produce the same response. |

### 3.2 User Management (Admin)

| ID | Requirement |
|----|-------------|
| FR-USER-1 | Admin can list users with search, role and active/inactive filters. |
| FR-USER-2 | Admin can create users with any role. |
| FR-USER-3 | Admin can change a user's name, role and active status. Users are never deleted, only deactivated. |
| FR-USER-4 | Admin cannot deactivate their own account or remove their own Admin role. |
| FR-USER-5 | Password hashes are never returned by the API. |

### 3.3 Categories, Warehouses and Suppliers

| ID | Requirement |
|----|-------------|
| FR-MD-1 | Category and warehouse names are unique. |
| FR-MD-2 | A warehouse has an optional location and capacity (positive integer, in units). Capacity is not a hard limit: before an action that would exceed it (stock in, count adjustment, new product with initial stock, moving a product, CSV import, receiving an order) or lowering it below the current stock, the UI asks for confirmation. |
| FR-MD-3 | A supplier has a name, email, phone, optional address and a unique 10–11 digit tax number. |
| FR-MD-4 | A category or warehouse with products cannot be deleted. A supplier without orders is deleted; a supplier with orders is archived (hidden from lists, kept in order history). A supplier with open orders cannot be deleted. |

### 3.4 Products

| ID | Requirement |
|----|-------------|
| FR-PRD-1 | A product has a name, SKU, optional description, category, warehouse, critical stock level and price. |
| FR-PRD-2 | The SKU is unique among active (not archived) products and consists of letters, digits and single hyphens (e.g. `MOUSE-001`). It is stored in upper case. |
| FR-PRD-3 | Price is between 0 and 99,999,999.99 with at most two decimals. |
| FR-PRD-4 | Initial stock can be given at creation; it is recorded as an `IN` movement. |
| FR-PRD-5 | Stock cannot be changed through product update; it changes only through stock movements. |
| FR-PRD-6 | A product is "low stock" when its stock is less than or equal to its critical stock level. |
| FR-PRD-7 | Products can be filtered by category, warehouse and low stock, and sorted by name, SKU, price, stock and date. |
| FR-PRD-8 | A product without history is deleted; a product with stock movements or order lines is archived (hidden from lists and new operations, kept in history). A product in an open order cannot be deleted. |

### 3.5 Stock Movements

| ID | Requirement |
|----|-------------|
| FR-STK-1 | Movement types: `IN` (stock in), `OUT` (stock out), `ADJUSTMENT` (stock count). |
| FR-STK-2 | Stock in/out quantity is between 1 and 1,000,000. |
| FR-STK-3 | Stock can never go negative, even when two stock-outs arrive at the same time. |
| FR-STK-4 | For an adjustment, the user enters the counted stock; the system records the difference. If it equals the current stock, the request is rejected because no adjustment is needed. |
| FR-STK-5 | Every movement records the previous stock, new stock, quantity, user, date and an optional note (max 255 characters). |
| FR-STK-6 | Movements cannot be edited or deleted. |
| FR-STK-7 | Movements can be filtered by product, type and date range. |

### 3.6 Purchase Orders

| ID | Requirement |
|----|-------------|
| FR-PO-1 | An order has a supplier, 1–100 lines (product, quantity 1–100,000, unit price), an optional expected date and note. |
| FR-PO-2 | The system generates the order number (`PO-<year>-<number>`) and the total amount. |
| FR-PO-3 | Status flow: `PENDING → APPROVED → RECEIVED`; `PENDING` and `APPROVED` orders can be `CANCELLED`. No other transitions are allowed. |
| FR-PO-4 | When an order is received, every line is added to stock as an `IN` movement linked to the order, in a single transaction. |
| FR-PO-5 | An order cannot be received twice, even if two requests arrive at the same time. |
| FR-PO-6 | Orders can be filtered by status and supplier. |

### 3.7 Dashboard

| ID | Requirement |
|----|-------------|
| FR-DSH-1 | Summary figures: number of products, low stock products, pending and approved orders, today's movements. |
| FR-DSH-2 | Lists of low stock products, open orders and recent movements. |
| FR-DSH-3 | Total stock value by warehouse (stock × price). |
| FR-DSH-4 | Chart of daily stock in and stock out for the last 14 days. |
| FR-DSH-5 | Each figure links to the matching filtered list. |

### 3.8 Lists and Export

| ID | Requirement |
|----|-------------|
| FR-LST-1 | All lists support pagination (1–100 records per page), search, sorting and filters. |
| FR-LST-2 | Paging through a sorted list never skips or repeats a record. |
| FR-LST-3 | The list state is kept in the URL, so reloading or sharing a link opens the same view. |
| FR-LST-4 | Product and movement lists, and a warehouse's products, can be exported as Excel, PDF or CSV (CSV is protected against formula injection; PDF supports Turkish characters). |
| FR-LST-5 | Products can be imported from a CSV file. Rows are validated before sending, each valid row is created with the existing product endpoint and the result is shown per row. |
| FR-LST-6 | A bell in the header shows the number of products at critical stock and lists the lowest ones; it refreshes periodically and after every stock change. |
| FR-LST-7 | Supplier and warehouse detail pages show the supplier's orders, and the warehouse's products and occupancy (total stock / capacity). |

### 3.9 Audit Log

| ID | Requirement |
|----|-------------|
| FR-AUD-1 | Every successful data-changing request is recorded with user, request id, path, affected record, status code, body and IP. |
| FR-AUD-2 | Passwords and tokens are never written to the audit log. |

---

## 4. Non-Functional Requirements

### 4.1 Security
- All endpoints require authentication unless explicitly marked public.
- Permissions are enforced by the API; the UI only hides what the user cannot use.
- Rate limiting: 300 requests per minute per IP; 10 login attempts per minute per IP and email. Counters are kept in Redis, so they survive an API restart.
- Request bodies are limited to 100 KB; unknown fields are rejected.
- Secrets exist only on the server; there are no API keys in the frontend.

See [04-security.md](04-security.md).

### 4.2 Data Integrity
- Business rules are enforced both in code and as database constraints (`stock >= 0`, `price >= 0`, `quantity > 0`, unique SKU, foreign keys).
- Operations that change stock run in database transactions.

### 4.3 Reliability and Operations
- The application starts with a single command on any machine with Docker.
- Services start in order and wait for each other's health checks.
- The application refuses to start with missing or invalid configuration and says why.
- The database can be backed up and restored with a script; the last 7 backups are kept.
- If the database is unreachable, the API answers with 503 and recovers when it is back.
- Category, warehouse and supplier lists are cached in Redis. A change made through the application is visible immediately; the application also works without Redis.
- Database connections are shared through a pool of limited size. A request that cannot get a connection, or a query that runs too long, is stopped with 503 instead of waiting forever.

### 4.4 Usability
- Turkish user interface with Turkish error messages.
- Works on desktop and phone screens.
- Every response has a request id to help trace reported problems.

### 4.5 Maintainability
- Interactive API documentation (Swagger) at `/api/docs`.
- Automated tests: unit, integration (real database) and end-to-end. See [06-testing.md](06-testing.md).

---

## 5. Validation Rules Summary

| Field | Rule |
|-------|------|
| Email | Valid email, max 255 characters, unique per user |
| Password | 8–72 characters, max 72 bytes, at least one letter and one digit |
| Name (user, category, warehouse) | Required, max 100 characters |
| Name (product, supplier) | Required, max 150 characters |
| SKU | Required, max 50 characters, `A-Z`, `0-9`, single hyphens; unique |
| Price, unit price | 0 – 99,999,999.99, max 2 decimals |
| Stock, critical stock | Integer ≥ 0 |
| Movement quantity | 1 – 1,000,000 (counted stock for adjustments: 0 – 1,000,000) |
| Order line quantity | 1 – 100,000 |
| Order lines | 1 – 100 per order |
| Tax number | 10 or 11 digits, unique |
| Note (movement) | Max 255 characters |

---

## 6. Assumptions

- Each product belongs to exactly one warehouse.
- There is a single currency.
- Stock is counted in whole units.
- The application is served over HTTPS. A self-signed certificate is used by default; a public deployment needs a certificate from a certificate authority.

---

## 7. Out of Scope

These were deliberately left out of this version. Some are listed as future work in [07-roadmap.md](07-roadmap.md).

| Item | Reason |
|------|--------|
| Sales orders and customers | The project focuses on stock and purchasing |
| Stock of one product in several warehouses, transfers | Each product belongs to one warehouse (see assumptions) |
| Batch/lot and expiry tracking | Not required for the product types handled |
| Password reset, email verification, 2FA | Requires an email service |
| Email notifications | Requires an email service; an in-app alert is used instead |
| Barcode/QR support | Requires hardware integration |
| Multiple currencies, price history | Single-currency assumption |
