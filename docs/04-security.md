# 04 - Security

## Authentication

| Topic | Implementation |
|-------|----------------|
| Password storage | bcrypt (10 rounds). The plain password is never stored or logged. |
| Password length | Max 72 bytes, so bcrypt never silently truncates a password. |
| Login timing | A dummy password comparison runs even when the user does not exist, so registered emails cannot be guessed from response times. |
| Access token | JWT, valid for 15 minutes. Contains user id, email and role. |
| Live user check | The user is loaded from the database on every request. A deactivated user loses access immediately; role changes take effect immediately. |
| Refresh token | 48 random bytes. Only its SHA-256 hash is stored. Valid for 7 days. |
| Token rotation | Each refresh invalidates the old refresh token. If a used token is presented again, it is treated as stolen and all of the user's sessions are revoked. |
| Logout | The refresh token is revoked in the database. |
| Password change | Users change their own password by entering the current one. A wrong current password returns 400; the new password must differ from the current one. |
| Password reset | An Admin can set a new password for another user (e.g. a forgotten password). Admins cannot reset their own password this way. |
| After a password change or reset | All of the user's refresh tokens are revoked, so other sessions cannot get new access tokens. The UI logs the user out after a change. |

## Authorization

- `JwtAuthGuard` and `RolesGuard` are applied globally. An endpoint is public only when marked with `@Public()`.
- Role rules are declared with `@Roles()` on controllers; rules that depend on business logic are checked in services. For example, Staff cannot adjust stock counts and can only receive orders.
- The UI hides buttons and menus the user is not allowed to use. The real check is always in the API; requests that bypass the UI are rejected too.

| Action | ADMIN | WAREHOUSE_MANAGER | STAFF | VIEWER |
|--------|:-----:|:-----------------:|:-----:|:------:|
| View all lists and details | ✓ | ✓ | ✓ | ✓ |
| Create/update categories, warehouses, suppliers, products | ✓ | ✓ | | |
| Delete categories, warehouses, suppliers, products | ✓ | | | |
| Stock in/out | ✓ | ✓ | ✓ | |
| Stock count adjustment | ✓ | ✓ | | |
| Create, approve, cancel orders | ✓ | ✓ | | |
| Receive orders | ✓ | ✓ | ✓ | |
| Change own password | ✓ | ✓ | ✓ | ✓ |
| User management, password reset | ✓ | | | |

## Rate limiting

| Limit | Value | Scope |
|-------|-------|-------|
| General | 300 requests per minute (`THROTTLE_LIMIT`) | Per IP, all endpoints |
| Login attempts | 10 attempts per minute | Per IP + email; register, login and token refresh |

Counters are kept in Redis when `REDIS_URL` is set (always in the Docker setup). Restarting the API therefore does not reset them, so the login limit cannot be bypassed by forcing a restart, and several API instances would share one counter. If Redis is unreachable, the API logs a warning and counts in memory until Redis is back; requests are never rejected because Redis is down.

In the Docker setup, requests arrive through nginx. With `TRUST_PROXY=1`, the API sees the real client IP. nginx ignores any `X-Forwarded-For` header sent by the client and writes its own value, so the limit cannot be bypassed by spoofing that header.

## Input validation

- Every request body and query parameter is validated with DTOs. Fields not defined in the DTO are rejected (400).
- Request bodies are limited to 100 KB.
- Database queries are parameterized by Prisma, so they are not open to SQL injection.
- Business rules are also enforced as CHECK constraints in the database (see [02-database-design.md](02-database-design.md)).

## HTTP security

- `helmet` adds security headers such as `Content-Security-Policy`, `X-Content-Type-Options` and `X-Frame-Options`.
- Error responses never include stack traces or database details; those only go to the server log.
- In Docker, the database and the API expose no ports to the outside; only nginx is reachable.
- nginx serves the application over HTTPS (TLS 1.2 and 1.3 only); plain HTTP requests are redirected to HTTPS. Login data and tokens never travel unencrypted.

## Secrets

- Secrets (`JWT_ACCESS_SECRET`, the database password) exist only in the API container's environment variables. There are no API keys in the frontend.
- `.env`, `.env.prod`, backup files and the HTTPS certificate with its private key (`certs/`) are excluded from git.
- Environment variables are validated at startup. For example, the application refuses to start with a JWT secret shorter than 32 characters.
- The API container runs as a non-root user.

## Audit log

- Every successful data-changing request (POST, PUT, PATCH, DELETE) is written to the `audit_logs` table: user, request id, path, affected record, status code, body and IP.
- `password`, `passwordHash`, `currentPassword`, `newPassword`, `refreshToken` and `accessToken` fields are removed before the record is written.
- Login/logout requests are not recorded.

## Known limitations

- Session data is stored in the browser's `localStorage`. This is weaker against XSS than an httpOnly cookie. Switching to cookies would change the API's authentication contract, so it has not been done.
- HTTPS uses a self-signed certificate, so browsers show a warning. A public deployment needs a certificate from a certificate authority (see [05-setup.md](05-setup.md)).
- After a password change or reset, an access token that was already issued stays valid until it expires (at most 15 minutes); only new tokens are blocked.
- There is no self-service "forgot password" by email; an Admin resets the password instead.
- The seeded test users have publicly known passwords. In real use, change their passwords or deactivate them.
