# Stock and Warehouse Management System

[![CI](https://github.com/raufcanozen/stok-depo/actions/workflows/ci.yml/badge.svg)](https://github.com/raufcanozen/stok-depo/actions/workflows/ci.yml)

A web application for managing products, warehouses, stock movements, suppliers and purchase orders, with role-based access control.

## Project Overview

The system provides:

- **Product management:** Products with category and warehouse, unique SKU, critical stock level, bulk import from CSV
- **Stock movements:** Stock in, stock out and stock count adjustment. Every movement stores the previous and new stock; stock can never go negative.
- **Purchase orders:** Multi-line orders with an approval workflow; received orders are added to stock automatically
- **Role-based access control:** Admin, Warehouse Manager, Staff and Viewer roles
- **Dashboard:** Summary figures, critical stock alerts, stock value by warehouse, 14-day movement chart
- **In-app alert:** A bell in the header shows how many products are at critical stock, on every page
- **Detail pages:** Product history, supplier orders, warehouse occupancy and contents
- **Lists and reports:** Pagination, search, filtering, sorting; export to Excel, PDF and CSV
- **Safe deletion:** Products and suppliers with history are archived, so past movements and orders stay intact
- **Audit log:** Every data-changing action is recorded with who, when and from which IP
- **One-command setup:** Database, API and web start together with Docker, served over HTTPS
- **Continuous integration:** Lint, build and all tests run on GitHub Actions for every push

## Tech Stack

| Layer | Technology |
|-------|------------|
| Backend API | Node.js 22 + NestJS 12 + TypeScript (ESM) |
| Frontend | Angular 22 + NG-ZORRO 22 + TypeScript |
| Database | PostgreSQL 17 |
| Cache and rate limit store | Redis 7 (optional; temporary data only) |
| ORM | Prisma 7 |
| Auth | JWT (access token) + single-use refresh token |
| API documentation | Swagger (OpenAPI) |
| Testing | Vitest, Supertest |
| CI | GitHub Actions |
| Deployment | Docker, Docker Compose, nginx (HTTPS) |

## Documentation

All project documentation is located in the `/docs` directory:

| Document | Description |
|----------|-------------|
| [00-requirements.md](docs/00-requirements.md) | Functional and non-functional requirements, validation rules, scope |
| [01-architecture.md](docs/01-architecture.md) | Architecture, layers and request flow |
| [02-database-design.md](docs/02-database-design.md) | Database schema, relations and constraints |
| [03-api-spec.md](docs/03-api-spec.md) | REST API endpoints, permissions and error format |
| [04-security.md](docs/04-security.md) | Security design |
| [05-setup.md](docs/05-setup.md) | Setup, environment variables, backups and troubleshooting |
| [06-testing.md](docs/06-testing.md) | Testing strategy and how to run the tests |
| [07-roadmap.md](docs/07-roadmap.md) | Development milestones and future work |
| [08-performance.md](docs/08-performance.md) | Performance test data, load test and measured results |
| [openapi.json](docs/openapi.json) | OpenAPI schema |
| [api-dokumantasyonu.html](docs/api-dokumantasyonu.html) | HTML version of the API documentation |

The live Swagger UI is available at `/api/docs` in the running application.

> The user interface and API messages are in Turkish.

## Getting Started

### Prerequisites

- Docker and Docker Compose (buildx 0.17 or later)
- For local development: Node.js 22

### Run with a single command

From the project root:

```bash
./start.sh
```

On the first run it:
- Generates random secrets and writes them to `.env.prod`.
- Creates a self-signed certificate for HTTPS in `certs/`.
- Builds the images and applies the database migrations.
- Loads sample data and test users.

The application opens at `https://localhost:8443` and Swagger at `https://localhost:8443/api/docs`. `http://localhost:8080` redirects to HTTPS. Because the certificate is self-signed, the browser shows a warning the first time; you can continue to the site.

To stop:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod down
```

On Windows, run `./start.sh` in Git Bash or WSL. For manual setup, the development environment and troubleshooting, see [05-setup.md](docs/05-setup.md).

Data is kept in a Docker volume. Running `./start.sh` again rebuilds and restarts the application without deleting data; `down` also keeps it. Only `down -v` deletes all data.

### Development commands

| Folder | Command | Description |
|--------|---------|-------------|
| `api/` | `npm run start:dev` | API in watch mode at `http://localhost:3000/api` |
| `api/` | `npm test` / `npm run test:int` / `npm run test:e2e` | Unit, integration and end-to-end tests |
| `api/` | `npx prisma migrate deploy` | Apply new migrations without touching existing data |
| `web/` | `npm start` | UI at `http://localhost:4200` (proxies `/api` to the API) |
| `web/` | `npm run build` | Production build |

### Test users

These users are created by the seed script (`api/prisma/seed.ts`). On an empty database it also adds sample stock movements for the last two weeks so the dashboard chart has data; it never changes existing records.

| Email | Role |
|-------|------|
| admin@stokdepo.com | ADMIN |
| mudur@stokdepo.com | WAREHOUSE_MANAGER |
| personel@stokdepo.com | STAFF |
| izleyici@stokdepo.com | VIEWER |

### Project Structure

```
stok-depo/
├── api/                      NestJS REST API
│   ├── prisma/               Schema, migrations, seed
│   ├── src/                  Modules (auth, products, stock-movements, purchase-orders ...)
│   ├── test/                 E2E tests
│   └── Dockerfile
├── web/                      Angular frontend
│   ├── src/app/              Pages, services, shared components
│   ├── nginx.conf            Production server and /api proxy
│   └── Dockerfile
├── docs/                     Documentation
├── scripts/
│   ├── backup-db.sh          Database backup
│   └── generate-cert.sh      Self-signed HTTPS certificate
├── .github/workflows/ci.yml  CI: lint, build and tests on every push
├── start.sh                  One-command startup
├── docker-compose.yml        Development: database and Redis
└── docker-compose.prod.yml   Full stack: database + Redis + API + web
```

## Development Roadmap

| Milestone | Description | Status |
|-----------|-------------|--------|
| M1 | Foundation: NestJS, Prisma, PostgreSQL, error handling, Swagger | Done |
| M2 | Authentication and user management | Done |
| M3 | Categories, warehouses, suppliers and products | Done |
| M4 | Stock movements | Done |
| M5 | Purchase orders | Done |
| M6 | Tests, security and audit log | Done |
| M7 | Angular frontend | Done |
| M8 | Dashboard, CSV export and improvements | Done |
| M9 | Docker deployment and documentation | Done |
| M10 | Performance: indexes, connection pool, Redis | Done |
| M11 | CI, HTTPS, in-app alert, bulk import, archiving, detail pages, Excel/PDF export | Done |

See [07-roadmap.md](docs/07-roadmap.md) for details and future work.

## Security

- JWT authentication with refresh token rotation (reuse of a token revokes all sessions)
- Role-based access control (all endpoints are protected by default)
- Passwords hashed with bcrypt; users can change their password and Admins can reset it (all sessions are closed afterwards)
- Rate limiting (general and for login attempts)
- Input validation with DTOs; unknown fields are rejected
- Parameterized queries via Prisma (SQL injection prevention)
- Security headers (helmet)
- HTTPS with HTTP-to-HTTPS redirect (TLS 1.2 and 1.3)
- Audit log without passwords or tokens

See [04-security.md](docs/04-security.md) for the complete security design.

## License

This project was developed as part of an internship.
