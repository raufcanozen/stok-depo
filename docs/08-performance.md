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
| Product search (name) | `GET /api/products?search=mouse` |
| Product search (part of SKU) | `GET /api/products?search=01234` |
| Low stock products | `GET /api/products?lowStock=true&sortBy=stock&order=asc` |
| Products by price, page 50 | `GET /api/products?sortBy=price&order=asc&page=50` |
| Movement history of one product | `GET /api/stock-movements?productId=1234` |
| Stock-outs of the last 14 days | `GET /api/stock-movements?type=OUT&startDate=…&endDate=…` |
| Movement search (product name) | `GET /api/stock-movements?search=klavye` |
| Pending orders | `GET /api/purchase-orders?status=PENDING` |
| Order search (supplier name) | `GET /api/purchase-orders?search=Tedarikçi 15` |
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
