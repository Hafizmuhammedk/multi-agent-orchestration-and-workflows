# Compute Engine and Redis deployment

This deployment runs the backend in Docker on a Compute Engine VM and connects
to a Redis server installed on that same VM. Redis is used only as a cache;
PostgreSQL remains the durable source of truth.

For the maintained HTTPS, Nginx trusted-proxy, GCP firewall, CORS, and Vercel
handoff, see [HTTPS_AND_VERCEL_RUNBOOK.md](HTTPS_AND_VERCEL_RUNBOOK.md).

## 1. Install Redis on the VM

```bash
sudo apt-get update
sudo apt-get install -y redis-server
sudo systemctl enable --now redis-server
redis-cli ping
```

The final command must return `PONG`.

## 2. Secure Redis

Set a long random Redis password, keep protected mode enabled, and never create
a public GCP firewall rule for TCP `6379`.

The backend container reaches the VM through `host.docker.internal`, which
`compose.yaml` maps to Docker's host gateway. Find the Docker bridge address:

```bash
ip -4 address show docker0
```

In `/etc/redis/redis.conf`:

- Keep `protected-mode yes`.
- Set `requirepass` to a long generated password.
- Add the shown `docker0` address to the `bind` line alongside `127.0.0.1`.
- Set a `maxmemory` budget that leaves enough RAM for the API, database clients,
  and operating system, and use `maxmemory-policy allkeys-lru` for this cache-only
  workload.
- Keep port `6379` blocked from public ingress.

Inspect the Compose network subnet after it is created and allow TCP `6379` at
the host firewall only from that Docker subnet to the host-gateway address.
Never use a public source range. Decide explicitly whether cache persistence is
needed; for a cache-only server, disabling RDB/AOF avoids unnecessary disk I/O.

Restart and verify Redis after editing:

```bash
sudo systemctl restart redis-server
sudo systemctl --no-pager --full status redis-server
```

If the backend runs directly on the VM instead of in Docker, Redis can remain
bound only to `127.0.0.1` and `REDIS_HOST` should be `127.0.0.1`.

## 3. Configure the backend

From the repository root on the VM:

```bash
cd backend/deploy/gcp
test -f ../../../.env || cp .env.example ../../../.env
chmod 0600 ../../../.env
```

Populate the repository-root `.env` through the deployment secret workflow.
For the supplied Docker Compose deployment, configure:

```text
APP_ENV=production
API_AUTH_TOKEN=<strong-proxy-only-secret>
IDENTITY_SIGNING_SECRET=<different-strong-proxy-only-secret>
AUTH_SESSION_TTL_SECONDS=604800
AUTH_RATE_LIMIT_PER_MINUTE=10
CORS_ALLOWED_ORIGINS=https://<approved-frontend-domain>
REDIS_HOST=host.docker.internal
REDIS_PORT=6379
REDIS_DB=0
REDIS_NAMESPACE=mentrex-prod
REDIS_ENABLED=true
REDIS_REQUIRED=true
REDIS_CLUSTER_MODE=false
REDIS_TLS_ENABLED=false
REDIS_USERNAME=
REDIS_PASSWORD=<same-long-password-configured-in-redis.conf>
```

Do not commit the populated `.env`. A normal single Redis server is not a Redis
Cluster, so keep `REDIS_CLUSTER_MODE=false`.

The backend supports first-party email/password accounts and optional Google
login through Supabase Auth. Passwords are stored as salted scrypt hashes, while
revocable opaque sessions are stored only as SHA-256 token hashes. Production
login sets a host-only `Secure`, `HttpOnly`, `SameSite=Lax` cookie. The frontend
must call the API with credentials enabled; never copy `API_AUTH_TOKEN`,
`IDENTITY_SIGNING_SECRET`, or a backend session token into a `VITE_*` variable
or browser storage.

Authentication endpoints:

```text
GET  /auth/config
POST /auth/register
POST /auth/login
POST /auth/google
POST /auth/logout
GET  /auth/me
```

`POST /auth/register` and `POST /auth/login` accept JSON containing `email` and
`password`. Registration requires a password between 12 and 128 characters.
When Google login is enabled, `POST /auth/google` accepts
`{"access_token":"<supabase-session-access-token>"}` and exchanges a verified,
Google-backed Supabase identity for the same backend session cookie. Configure
`SUPABASE_AUTH_ENABLED=true`, `SUPABASE_URL`, and
`SUPABASE_PUBLISHABLE_KEY`. A legacy `SUPABASE_ANON_KEY` is also accepted, but
the service-role key must never be used for this endpoint.
`GET /auth/config` returns only the browser-safe Supabase project URL and
publishable key when Google login is enabled. The frontend uses that response to
start the OAuth redirect and never receives the Supabase service-role key.
The response contains the safe user record, not the session token. A valid
account session automatically scopes conversation, chat, upload, rename, and
deletion operations to that user's immutable backend user ID.

In Supabase Authentication settings, enable Google, add the exact frontend
origin to the redirect allow list, and use the Supabase callback URL shown in
the provider page as the authorized redirect URI in Google Cloud. Add both
`http://localhost:5174` for local development and the exact production frontend
URL; avoid a broad production wildcard.

When the frontend and API are on different sites (for example, a Vercel domain
calling `api.thanseef.in`), set `AUTH_COOKIE_SAMESITE=none`. This is accepted
only in production, where the cookie is also `Secure`. When both use subdomains
of the same site, keep the safer `AUTH_COOKIE_SAMESITE=lax`. In both cases,
`CORS_ALLOWED_ORIGINS` must contain the exact frontend origin.

## 4. Start the backend

```bash
docker compose --env-file ../../../.env up --build -d
docker compose --env-file ../../../.env ps
docker compose --env-file ../../../.env logs --tail=100 backend
```

### GitHub Actions production deployment

The production workflow starts only after the `Backend CI` workflow succeeds for
a push to `main`, and deploys only that exact commit while it remains the current
`origin/main` tip. A protected manual dispatch can deploy the current `main` tip
as well. Configure a GitHub environment named `production`, restrict it to the
`main` branch, and enable required reviewers. Add these environment secrets:

```text
PRODUCTION_HOST
PRODUCTION_USER
PRODUCTION_SSH_PRIVATE_KEY
PRODUCTION_KNOWN_HOSTS
```

`PRODUCTION_USER` should be a dedicated, non-root deployment account. It needs
read/write access to the Git checkout at `/opt/mentrex`, read-only credentials
for fetching this repository when the remote is private, and non-interactive
Docker access either directly or through `sudo -n`. Keep the private key
restricted to this deployment account. The account that owns the checkout is
the simplest safe choice; do not point CI at a different account and bypass
Git's ownership checks.

Store the VM's exact SSH host-key line in `PRODUCTION_KNOWN_HOSTS`. Obtain the
key through a trusted administrative path and verify its fingerprint against an
independent trusted source before saving it in GitHub. Do not accept an
unverified key discovered dynamically during a workflow run; deployments use
strict host-key checking and fail when the configured host is absent.

Before enabling the workflow, ensure the VM checkout is clean, the `origin`
remote can fetch `main` without prompting, and `/opt/mentrex/.env` exists with no
group or other permissions (`chmod 600 /opt/mentrex/.env`). The workflow also
requires an existing regular `backend/token.json` file and verifies that its host
GID matches the effective `GMAIL_TOKEN_HOST_GID`. Application credentials remain
in the VM files and are not GitHub Actions secrets.

The rollout preserves the previous backend image. If the replacement fails its
bounded readiness or Redis checks, the workflow restores the previous checkout
and image before reporting failure.

The Compose file binds the API to VM loopback on port `8000`. Put a VM-local TLS
reverse proxy in front of it. It must preserve cookies and the exact browser
`Origin` header. Cookie-authenticated users do not need proxy identity headers.
The existing trusted-proxy integration remains available for server-authenticated
requests and must attach `X-API-Key`, `X-User-ID`, and `X-User-Signature`.

## 5. Validate

Check Redis on the host without placing the password on the command line:

```bash
read -rsp 'Redis password: ' REDISCLI_AUTH
export REDISCLI_AUTH
redis-cli -h 127.0.0.1 ping
unset REDISCLI_AUTH
```

Check the backend and its Redis connection:

```bash
curl --fail http://127.0.0.1:8000/ready

docker compose --env-file ../../../.env exec backend \
  getent hosts host.docker.internal

docker compose --env-file ../../../.env exec backend python -c \
  "from app.services.redis_service import redis_service; assert redis_service.check_health(); print('Redis ready')"
```

Then perform the credentialed application checks from `AGENTS.md`: create a
conversation, verify Alex and Simon routing, upload and query a harmless PDF via
Ethan, check the final SSE event, delete the conversation, and confirm its local,
Redis, and Pinecone resources are gone.

## Cut over from a previous cache

PostgreSQL is the durable source of truth, so cache data does not need to be
copied. Use a cold cutover:

1. Stop traffic to every backend worker.
2. Deploy all workers with the same Redis configuration and namespace.
3. Validate the new deployment before restoring traffic.
4. Review and remove only the application's `mentrex:*` keys from the previous
   cache, or wait at least the maximum cache TTL.

Do not use `FLUSHDB` on a shared Redis server.
