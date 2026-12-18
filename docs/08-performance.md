# 08 - Performance

This document describes how performance is measured and records the results of each optimization step. Every change is measured before and after with the same data and the same load.

## Test data

Measurements use a **separate database** (`stok_depo_perf`) so that real data is never touched. The generator refuses to run against any database whose name does not end with `_perf`.

| Table | Rows |
|-------|-----:|
| Products | 20,000 |
| Stock movements (spread over the last 365 days) | 300,000 |
| Purchase orders | 10,000 |
| Purchase order lines | 20,000 |
| Suppliers | 200 |
| Categories | 50 |
| Warehouses | 10 |

The data is synthetic: product names combine common words ("Kablosuz Mouse 123") so that searches return realistic result counts. The database takes about 72 MB.

## How to run

The development database must be running (`docker compose up -d` in the project root). Run the following in `api/`, each in its own terminal where noted:

1. Generate the test data (about 10 seconds; can be repeated, it always recreates the same amount of data in `stok_depo_perf` only):

   ```bash
   npm run perf:seed
   ```

2. Start the API against the perf database (terminal 1):

   ```bash
   npm run perf:api
   ```

3. Run the load test (terminal 2, about 2 minutes):

   ```bash
   npm run perf:bench
   ```

The load test only sends read (GET) requests. Each scenario runs for 10 seconds with 10 concurrent connections (`BENCH_SECONDS` and `BENCH_CONNECTIONS` change this). The output is a Markdown table that can be pasted below.

## Scenarios

| Scenario | Request |
|----------|---------|
| Product list (first page) | `GET /api/products` (default order: newest first) |
| Product search (name) | `GET /api/products?search=mouse` |
| Product search (part of SKU) | `GET /api/products?search=01234` |
| Low stock products | `GET /api/products?lowStock=true&sortBy=stock&order=asc` |
| Products by price, page 50 | `GET /api/products?sortBy=price&order=asc&page=50` |
| Movement history of one product | `GET /api/stock-movements?productId=1234` |
| Stock-outs of the last 14 days | `GET /api/stock-movements?type=OUT&startDate=…&endDate=…` |
| Movement search (product name) | `GET /api/stock-movements?search=klavye` |
| Pending orders | `GET /api/purchase-orders?status=PENDING` |
| Order search (supplier name) | `GET /api/purchase-orders?search=Tedarikçi 15` |
| Category list (with product counts) | `GET /api/categories?limit=100` |
| Warehouse list (with product counts) | `GET /api/warehouses?limit=100` |
| Supplier list (with order counts) | `GET /api/suppliers?limit=100` |
| Reference: `/auth/me` | `GET /api/auth/me` (single-row lookup, the lower bound) |

## Results

Measured in a Linux container with 4 CPU cores; API, database and load generator on the same machine. Absolute numbers depend on the machine; the before/after comparison is what matters.

### Baseline (before optimizations)

| Scenario | Requests/s | Median (ms) | p99 (ms) | Errors |
|---|--:|--:|--:|--:|
| Product search (name) | 107 | 93 | 153 | 0 |
| Product search (part of SKU) | 117 | 82 | 135 | 0 |
| Low stock products | 316 | 31 | 52 | 0 |
| Products by price, page 50 | 306 | 32 | 51 | 0 |
| Movement history of one product | 434 | 21 | 39 | 0 |
| Stock-outs of the last 14 days | 275 | 36 | 54 | 0 |
| Movement search (product name) | 103 | 93 | 172 | 0 |
| Pending orders | 305 | 32 | 54 | 0 |
| Order search (supplier name) | 144 | 67 | 108 | 0 |
| Reference: `/auth/me` | 924 | 10 | 21 | 0 |

**Observations**
- Text searches are the slowest requests: "contains" searches (`ILIKE '%mouse%'`) cannot use the existing B-tree indexes, so PostgreSQL scans every product row.
- Requests that filter on indexed columns (one product's history, pending orders) are 3–4 times faster than searches.
- The `/auth/me` reference shows the fixed cost of a request (authentication, validation, logging): about 10 ms.

### Step 1: Search and filter indexes

Migration `20261215120000_arama_ve_filtre_indeksleri` adds only indexes; no table or row is changed:

| Index | Serves |
|-------|--------|
| `pg_trgm` extension + GIN trigram index on `products.name` | Product search and movement search by product name |
| GIN trigram index on `products.sku` | Search by part of a SKU |
| `products(created_at, id)` | Default product list order (newest first, `id` as tie-breaker) |
| `stock_movements(type, created_at)` | Movements of one type in a date range |

A trigram index splits text into three-letter pieces, so PostgreSQL can find rows that *contain* a word without reading the whole table. B-tree indexes only help with "starts with" or exact matches.

Both runs below were made on the same machine, one right after the other. The "Product list" scenario was added in this step, so the before column was measured again rather than copied from the baseline table.

| Scenario | Before (req/s) | After (req/s) | Before p50 (ms) | After p50 (ms) |
|---|--:|--:|--:|--:|
| Product list (first page) | 327 | 437 | 29 | 21 |
| Product search (name) | 116 | 412 | 84 | 23 |
| Product search (part of SKU) | 114 | 413 | 86 | 23 |
| Low stock products | 354 | 302 | 28 | 32 |
| Products by price, page 50 | 380 | 272 | 25 | 36 |
| Movement history of one product | 458 | 466 | 22 | 19 |
| Stock-outs of the last 14 days | 292 | 496 | 34 | 20 |
| Movement search (product name) | 91 | 123 | 107 | 78 |
| Pending orders | 271 | 291 | 36 | 33 |
| Order search (supplier name) | 144 | 135 | 66 | 72 |
| Reference: `/auth/me` | 732 | 822 | 12 | 11 |

Query times inside the database (`EXPLAIN ANALYZE`):

| Query | Before | After |
|-------|-------:|------:|
| Product search `mouse` (list + count) | 19 ms + 19 ms, full table scan | 2.8 ms + 1.9 ms, index |
| Product search `01234` (count) | 19 ms, full table scan | 0.1 ms, index |
| Product list, first page | 4 ms, scan and sort 20,000 rows | 0.06 ms, reads 20 rows from the index |
| Stock-outs of the last 14 days (count) | 9 ms | 0.6 ms, index only |
| Movement search `klavye` (count) | 39 ms | 18 ms |

**Observations**
- Product searches are now about 3.5 times faster and as fast as an ordinary indexed list.
- The query plans for "Low stock products" and "Products by price" did not change; their differences between runs are measurement noise (a repeated run gave 302 and 308 requests/s).
- Movement search improved less: "klavye" matches 2,000 products and about 30,000 movements, and the total count has to visit all of them.
- Order search (supplier name) did not change. The search combines the order number and the supplier name with OR across two tables, and the supplier table has only 200 rows; an index would not help here.
- The new indexes take about 11 MB on the perf database (300,000 movements); on a real database they are much smaller.

### Step 2: Connection pooling

The API talks to PostgreSQL through a pool of reusable connections (`pg` through Prisma's driver adapter). Opening a new connection for every request would add several milliseconds and load on the database; the pool keeps a few connections open and lends them to requests.

Before this step the pool used the library defaults: at most 10 connections and **no limit on waiting**. Under heavy load a request could wait for a free connection forever, and a runaway query could hold a connection indefinitely. The pool is now configured in `api/src/prisma/prisma.service.ts` with three environment variables:

| Variable | Default | Meaning |
|----------|--------:|---------|
| `DB_POOL_MAX` | 10 | Maximum number of open connections |
| `DB_POOL_TIMEOUT_MS` | 10000 | How long a request waits for a free connection; then 503 |
| `DB_STATEMENT_TIMEOUT_MS` | 30000 | Longest time one SQL query may run; PostgreSQL cancels it, the API answers 503 |

Unused connections are closed after 30 seconds, so the database is not kept busy when traffic is low.

**Choosing the pool size.** The full scenario set was run with different pool sizes (5 seconds per scenario, all 11 scenarios added up):

| Pool size | Load | Total req/s | Average median (ms) | Average p99 (ms) |
|--:|---|--:|--:|--:|
| 2 | 50 connections | 3,043 | 321 | 634 |
| 5 | 50 connections | 3,483 | 231 | 407 |
| 10 | 50 connections | 3,641 – 4,159 | 197 – 203 | 352 – 380 |
| 20 | 50 connections | 3,787 – 4,108 | 201 – 207 | 420 – 448 |
| 40 | 50 connections | 4,070 | 185 | 524 |
| 5 | 10 connections | 4,211 | 39 | 61 |
| 10 | 10 connections | 3,874 | 40 | 63 |
| 20 | 10 connections | 3,794 | 41 | 66 |

(Where a range is given, the run was repeated.)

**Observations**
- A pool that is too small is a real bottleneck: with 2 connections the median under heavy load is about 60% higher than with 10.
- Above 10 connections throughput does not improve. The API runs as one Node.js process, and its CPU, not the database, limits the request rate. More connections only add waiting inside PostgreSQL, which shows in the higher p99 values at 20 and 40.
- 10 is therefore kept as the default. It can be raised with `DB_POOL_MAX` if the API is ever run as several processes; the total must stay below PostgreSQL's `max_connections` (100 by default).
- The timeouts were checked separately: with a pool of 1 and a 100 ms wait limit, requests that cannot get a connection receive `503 Service Unavailable` instead of hanging, and with a 5 ms statement limit a slow search is cancelled with 503.

### Step 3: Caching lists in Redis

Category, warehouse and supplier lists are read on almost every screen (filters and selection boxes in forms) but change rarely. They also contain counts (products per category and warehouse, orders per supplier), which PostgreSQL has to compute on every request. These three lists are now cached in Redis.

**How the cache stays correct.** Each list has a version number in Redis, and every cache key contains it (`cache:categories:v3:{query}`). Every endpoint that can change a list increases its version when it succeeds, before the response is sent; the next request misses the cache and reads fresh data from the database:

| Change | Lists refreshed |
|--------|-----------------|
| Create, update or delete a category / warehouse / supplier | That list |
| Create, update or delete a product | Categories and warehouses (product counts) |
| Create a purchase order | Suppliers (order counts) |

The version is read before the database query. A request that was already reading while a change happened therefore stores its result under the old version, which is never read again. Entries also expire after 60 seconds. This is only a safety margin, for changes made directly in the database (seed script, restoring a backup) or while Redis was unreachable. If Redis is not configured or is down, lists are read from the database as before.

Measured with Redis running in both cases, one run right after the other:

| Scenario | Before (req/s) | After (req/s) | Before p50 (ms) | After p50 (ms) |
|---|--:|--:|--:|--:|
| Category list (with product counts) | 731 | 1,556 | 13 | 5 |
| Warehouse list (with product counts) | 622 | 1,871 | 15 | 5 |
| Supplier list (with order counts) | 516 | 1,581 | 18 | 5 |
| Reference: `/auth/me` | 2,397 | 2,106 | 3 | 4 |

**Observations**
- The cached lists are now 2–3 times faster and close to the `/auth/me` lower bound.
- Other scenarios are not cached and did not change beyond measurement noise. Products, stock movements and orders change all the time (every stock movement changes a product's stock), so caching them would bring little and risk showing outdated stock.
