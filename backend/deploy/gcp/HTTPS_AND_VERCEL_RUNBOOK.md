# HTTPS and Vercel deployment handoff

This document records the HTTPS, trusted-proxy, CORS, and Vercel integration
configured for the Mentrex backend on 2026-08-11. It intentionally contains no
API tokens, signing secrets, database credentials, Redis passwords, or HMAC
signatures.

## Current request path

```text
Vercel frontend (HTTPS)
  https://multi-agent-orchestration-and-workf.vercel.app
        |
        | HTTPS API requests
        v
GCP public API hostname
  https://api.thanseef.in
        |
        | TCP 443, TLS terminated by Nginx
        v
Nginx trusted proxy
  - injects backend API authentication
  - injects a signed owner identity
  - disables buffering for SSE
  - normalizes repeated leading slashes
        |
        | HTTP over VM loopback
        v
FastAPI Docker container
  127.0.0.1:8000 -> container port 8000
        |
        +--> PostgreSQL/Supabase durable persistence
        +--> VM-hosted Redis cache
        +--> Airtable, Pinecone, and model integrations
```

The public backend IP is currently `34.57.35.87`, and the DNS `A` record for
`api.thanseef.in` points to that address. Application clients should use the
hostname, not the IP address.

## Changes made

### Docker exposure

`backend/deploy/gcp/compose.yaml` binds the backend only to VM loopback:

```yaml
ports:
  - "127.0.0.1:8000:8000"
```

Port `8000` must not be publicly reachable. Nginx is the public entry point.

### Nginx trusted proxy

The active site is:

```text
/etc/nginx/sites-available/mentrex
```

`/etc/nginx/sites-enabled/mentrex` resolves to that file. The file is owned by
`root:root` with mode `600` because it contains trusted proxy credentials.

The effective non-secret behavior is equivalent to:

```nginx
server {
    server_name api.thanseef.in;

    location / {
        proxy_pass http://127.0.0.1:8000/;
        proxy_http_version 1.1;
        proxy_buffering off;
        proxy_cache off;

        # The live file attaches the API key and signed owner headers here.
        # Never put these values in Git, Vercel, or browser-visible variables.

        proxy_read_timeout 300s;
    }

    listen 443 ssl;
    # Certbot-managed certificate directives are present in the live file.
}

server {
    listen 80;
    server_name api.thanseef.in;
    return 301 https://$host$request_uri;
}
```

The trailing slash in this directive is deliberate:

```nginx
proxy_pass http://127.0.0.1:8000/;
```

It normalizes an older deployed frontend request from `//chat/stream` to
`/chat/stream`. The frontend must still be configured without a trailing slash;
the proxy normalization is defense in depth.

The trusted proxy currently uses one fixed owner identity. That is acceptable
only for a single-user/demo deployment. A real multi-user production deployment
must authenticate each user server-side and sign a distinct stable owner ID.

### Backend production environment

The ignored repository-root `.env` uses production mode and non-empty, distinct
authentication secrets:

```text
APP_ENV=production
API_AUTH_TOKEN=<secret>
IDENTITY_SIGNING_SECRET=<different-secret>
```

The production CORS allowlist includes the active Vercel origin and local
development origins. At the time of this handoff it includes:

```text
http://localhost:5173
http://localhost:5174
https://multi-agent-orchestration-and-workf.vercel.app
```

An older Vercel deployment hostname may remain temporarily allowlisted during
cutover. Remove obsolete origins after confirming they no longer serve traffic.
Origins must be exact and must not contain a trailing slash.

After any `.env` change, validate and recreate the backend:

```bash
cd /opt/mentrex
sudo docker compose \
  -f backend/deploy/gcp/compose.yaml \
  --env-file .env \
  config --quiet
sudo docker compose \
  -f backend/deploy/gcp/compose.yaml \
  --env-file .env \
  up -d --force-recreate backend
```

### TLS certificate

Certbot manages the certificate for:

```text
api.thanseef.in
```

Certificate paths are under:

```text
/etc/letsencrypt/live/api.thanseef.in/
```

The `certbot.timer` systemd timer is enabled for automatic renewal. Inspect the
current certificate instead of relying on a recorded expiry date:

```bash
sudo certbot certificates
sudo systemctl status certbot.timer --no-pager
sudo certbot renew --dry-run
```

Validate and reload Nginx after certificate or proxy changes:

```bash
sudo nginx -t
sudo systemctl reload nginx
sudo systemctl is-active nginx
```

Do not run `sudo nginx -T` in shared logs or paste its output into chat. The full
rendered configuration includes the trusted proxy headers.

### GCP firewall

The VM is `mentrex-prod` in project `simon-agent-503207`, network `default`, with
network tag `mentrex-prod`.

The ingress rule `allow-mentrex-https` allows public TCP `443` only for that
target tag:

```text
direction: INGRESS
source range: 0.0.0.0/0
target tag: mentrex-prod
allowed: tcp:443
disabled: false
```

Manage this rule from Google Cloud Shell or the Cloud Console. The VM service
account intentionally lacks permission to modify GCP firewall rules.

Inspect it from Cloud Shell:

```bash
gcloud compute firewall-rules describe allow-mentrex-https \
  --project=simon-agent-503207
```

Do not create public ingress rules for Redis `6379` or backend port `8000`.

## Vercel configuration

Configure this build-time environment variable in the Vercel project:

```text
VITE_API_URL=https://api.thanseef.in
```

Requirements:

- Do not add a trailing slash.
- Do not put `API_AUTH_TOKEN`, `IDENTITY_SIGNING_SECRET`, Redis credentials, or
  any backend secret in a `VITE_*` variable.
- Apply the variable to the Production environment.
- Redeploy after changing it; Vite embeds environment variables at build time.
- Hard-refresh the browser after deployment.

The repository frontend also strips trailing slashes in
`frontend/src/services/axios.ts` and `frontend/src/services/chatApi.ts`. Those
changes must be committed and deployed through the frontend's normal Git/Vercel
workflow to replace older bundles.

## Safe verification

### Public health and Swagger

```bash
curl --fail https://api.thanseef.in/ready
```

Expected:

```json
{"status":"ready"}
```

Browser endpoints:

```text
https://api.thanseef.in/docs
https://api.thanseef.in/openapi.json
```

### Vercel CORS preflight

```bash
curl -i -X OPTIONS https://api.thanseef.in/chat/stream \
  -H 'Origin: https://multi-agent-orchestration-and-workf.vercel.app' \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: content-type,cache-control'
```

Expected status and header:

```text
HTTP/1.1 200 OK
access-control-allow-origin: https://multi-agent-orchestration-and-workf.vercel.app
```

### Runtime state

```bash
sudo docker compose \
  -f backend/deploy/gcp/compose.yaml \
  --env-file .env \
  ps
ss -ltn | grep -E '(:80 |:443 |:8000)'
sudo systemctl is-active nginx
```

Expected listeners:

```text
0.0.0.0:80
0.0.0.0:443
127.0.0.1:8000
```

Redis health without printing its password:

```bash
sudo docker compose \
  -f backend/deploy/gcp/compose.yaml \
  --env-file .env \
  exec -T backend python -c \
  "from app.services.redis_service import redis_service; assert redis_service.check_health(); print('Redis ready')"
```

### Logs

```bash
sudo docker compose \
  -f backend/deploy/gcp/compose.yaml \
  --env-file .env \
  logs --since 15m --tail 300 backend
sudo tail -n 200 /var/log/nginx/access.log
sudo tail -n 100 /var/log/nginx/error.log
```

Never paste environment files, full Nginx output, authorization headers, signed
identity headers, database URLs, or private-key material into diagnostics.

## Troubleshooting

| Symptom | Likely cause | Check or fix |
| --- | --- | --- |
| Browser reports mixed content | HTTPS Vercel bundle calls an HTTP API | Set `VITE_API_URL=https://api.thanseef.in` and redeploy |
| Swagger works but frontend chat fails | Frontend build/config problem | Inspect the deployed bundle and Nginx/backend logs |
| `POST //chat/stream` returns `404` | Trailing slash in `VITE_API_URL` and older frontend bundle | Remove the trailing slash and redeploy; Nginx normalization is also enabled |
| UI says conversation no longer exists, but conversation GET is `200` | Older frontend interprets the malformed chat-route `404` as a missing conversation | Fix/redeploy the frontend; do not delete valid conversations |
| Conversation endpoints return `401` | Missing proxy API key or stale owner signature | Regenerate proxy headers from the current `.env`; never expose them to the browser |
| HTTPS times out and no request appears in Nginx logs | GCP TCP `443` ingress missing or target tag mismatch | Inspect `allow-mentrex-https` from Cloud Shell |
| Nginx returns `502` | Backend container is stopped, unhealthy, or not listening on loopback | Check Compose status, `/ready`, and backend logs |
| Certificate warning | Wrong hostname, expired certificate, or failed renewal | Use `api.thanseef.in`; inspect `certbot certificates` and renewal timer |
| Chat starts but chunks appear late | Proxy buffering or client timeout | Confirm `proxy_buffering off`, `proxy_cache off`, and SSE response headers |

## Backups and rollback

Root-only Nginx backups created during this repair include:

```text
/etc/nginx/sites-available/mentrex.pre-codex-20260810
/etc/nginx/sites-available/mentrex.pre-uri-normalization-20260811
```

These backups may contain obsolete trusted proxy credentials. Keep them
`root:root` mode `600`, never copy them into the repository, and remove them
after the current configuration has been stable long enough and credentials
have been rotated.

Before any rollback:

1. Confirm the exact backup being restored.
2. Preserve the current configuration separately.
3. Restore only the intended Nginx site file.
4. Run `sudo nginx -t`.
5. Reload Nginx only after validation succeeds.
6. Re-run public health, CORS, conversation, and SSE checks.

## Verification completed during the repair

- Public HTTPS health returned `200`.
- Swagger `/docs` and `/openapi.json` returned `200`.
- Vercel-origin CORS preflight returned `200` with the exact allowed origin.
- Conversation creation returned `201`.
- Streaming returned content events and a final `done: true` Alex event.
- The older `//chat/stream` request was normalized and returned `200`.
- Temporary conversation deletion returned `204`, followed by `404` on read.
- Redis health passed.
- Nginx configuration validation passed.
- Docker Compose validation passed.
- Backend unit tests: 106 passed.
- Backend compilation and dependency checks passed.
- Frontend build and lint passed.

