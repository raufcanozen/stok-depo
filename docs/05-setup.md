# 05 - Setup

There are two ways to run the project:

| Mode | When | Requirements |
|------|------|--------------|
| **Docker** | Running the application, installing it on another machine | Docker only |
| **Development** | Writing code (changes are reflected instantly) | Docker + Node.js 22 |

## 1. With Docker (single command)

Docker installed and running is all you need; there is no need to install Node.js or PostgreSQL. From the project root:

```bash
./start.sh
```

What the script does:
1. Checks that Docker is running.
2. Creates `.env.prod` with random secrets if it does not exist.
3. Creates a self-signed HTTPS certificate in `certs/` if there is none.
4. Builds the images, starts the database, migration, API and web services in order, and waits until they are all ready.
5. Loads sample data and test users on the first run.

Running the same command later updates and restarts the application; data is kept.

| URL | Contents |
|-----|----------|
| `https://localhost:8443` | Application |
| `https://localhost:8443/api/docs` | Swagger |
| `http://localhost:8080` | Redirects to HTTPS |

### HTTPS certificate

The certificate in `certs/` is self-signed and valid for `localhost` and `127.0.0.1` for 825 days. Browsers show a warning the first time ("Your connection is not private"); choose to continue to the site. The certificate and its private key are not committed to git.

To create a new certificate:

```bash
./scripts/generate-cert.sh --force
```

Then restart the web service so nginx loads it:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod restart web
```

To use a certificate from a certificate authority instead (for a real domain), place it as `certs/server.crt` and its key as `certs/server.key`, then restart the web service. `openssl` is needed to generate the self-signed certificate (`sudo apt install openssl` on Ubuntu).

**Windows:** Docker Desktop must be installed. Run `./start.sh` in Git Bash or WSL.

### Manual setup

To do the same without the script:

```bash
cp .env.prod.example .env.prod
```

Fill in `POSTGRES_PASSWORD` and `JWT_ACCESS_SECRET` in `.env.prod` (you can generate them with `openssl rand -hex 32`). Create the HTTPS certificate:

```bash
./scripts/generate-cert.sh
```

Then:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

To load sample data:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm migrate npx prisma db seed
```

### Common commands

Status:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod ps -a
```

API logs:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod logs -f api
```

Stop (data is kept):

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod down
```

Stop and delete all data:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod down -v
```

### Docker services

| Service | Image | Purpose |
|---------|-------|---------|
| `db` | `postgres:17-alpine` | Database; data is stored in the `pgdata` volume |
| `redis` | `redis:7-alpine` | Rate limit counters and list cache; temporary data only, nothing is written to disk |
| `migrate` | API build stage | Applies migrations and exits |
| `api` | `api/Dockerfile` | NestJS API; runtime packages only, non-root user |
| `web` | `web/Dockerfile` | nginx: HTTPS (HTTP redirects to it), Angular files, gzip, caching, `/api` proxy |

## 2. Development environment

**Database** (`localhost:5433`) and **Redis** (`localhost:6380`), from the project root:

```bash
docker compose up -d
```

**API**, in the `api` folder:

```bash
npm install
```

```bash
cp .env.example .env
```

Set `JWT_ACCESS_SECRET` in `.env` to a random value of at least 32 characters. Then:

```bash
npx prisma migrate dev
```

```bash
npx prisma db seed
```

```bash
npm run start:dev
```

The API runs at `http://localhost:3000/api` and Swagger at `http://localhost:3000/api/docs`.

**Web**, in a separate terminal, in the `web` folder:

```bash
npm install
```

```bash
npm start
```

The UI runs at `http://localhost:4200`. `/api` requests are forwarded to the API via `proxy.conf.json`.

## Environment variables

| Variable | Required | Default | Description |
|----------|:--------:|---------|-------------|
| `DATABASE_URL` | ✓ | — | PostgreSQL connection URL |
| `JWT_ACCESS_SECRET` | ✓ | — | JWT signing key, at least 32 characters |
| `JWT_ACCESS_EXPIRES_IN` | | `15m` | Access token lifetime (`15m`, `1h`, ...) |
| `JWT_REFRESH_EXPIRES_DAYS` | | `7` | Refresh token lifetime (days) |
| `THROTTLE_LIMIT` | | `300` | Max requests per IP per minute |
| `REDIS_URL` | | — | Redis for rate limit counters and the list cache (`redis://localhost:6380` in development, set automatically in Docker). Without it, counters are kept in memory and lists are not cached |
| `DB_POOL_MAX` | | `10` | Maximum number of database connections the API keeps open |
| `DB_POOL_TIMEOUT_MS` | | `10000` | How long a request waits for a free connection before it gets 503 |
| `DB_STATEMENT_TIMEOUT_MS` | | `30000` | Longest time a single SQL query may run; longer queries are cancelled (503) |
| `TRUST_PROXY` | | — | Number of proxies in front of the API (`1` in Docker) |
| `PORT` | | `3000` | API port |

In the Docker setup these are built by `docker-compose.prod.yml` from the values in `.env.prod`. `.env.prod` additionally contains:

| Variable | Description |
|----------|-------------|
| `POSTGRES_PASSWORD` | Database password |
| `JWT_ACCESS_SECRET` | JWT signing key |
| `WEB_PORT` | HTTP port; it only redirects to HTTPS (default `8080`) |
| `WEB_HTTPS_PORT` | HTTPS port the application is served on (default `8443`) |

## Backups

In the Docker setup, this backs up the database to the `backups/` folder and keeps the last 7 backups:

```bash
./scripts/backup-db.sh
```

Restore from a backup:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < backups/FILE_NAME.dump
```

## Troubleshooting

| Error | Solution |
|-------|----------|
| `compose build requires buildx 0.17.0 or later` | Update Docker and the `docker-buildx-plugin` package. If the buildx `Path:` line in `docker info` points to an old file (e.g. left over from an old Docker Desktop), remove that file or package. |
| `docker-credential-desktop: executable file not found` | Docker Desktop was removed but its setting remains. Delete the `"credsStore": "desktop"` line in `~/.docker/config.json`. |
| `Bind for 0.0.0.0:8080 failed: port is already allocated` | Port 8080 is in use. Set `WEB_PORT=8081` in `.env.prod` and start again. For port 8443, set `WEB_HTTPS_PORT`. |
| The web container keeps restarting, logs say `cannot load certificate` | The certificate is missing. Run `./scripts/generate-cert.sh`, then `./start.sh` again. |
| `permission denied ... docker.sock` | Add your user to the docker group: `sudo usermod -aG docker $USER`, then log out and back in. |
| `./start.sh: Permission denied` | `chmod +x start.sh scripts/backup-db.sh scripts/generate-cert.sh` |
| `bash\r` or `$'\r'` error on Windows | The file was checked out with Windows line endings (CRLF). Clone the repository again (with `.gitattributes` in place) or run `git add --renormalize .`. |
| API is "unhealthy" | Check the logs: `docker compose -f docker-compose.prod.yml --env-file .env.prod logs api`. It is usually a missing or invalid environment variable; the application prints the reason. |
