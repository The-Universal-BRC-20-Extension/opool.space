# Integration Summary and Publication Plan

This document is part of the repository and is intended for maintainers and deployers. It summarizes what has been validated and provides a checklist for releases and new deployments.

## What is functional (validated)

The following has been tested and works in production (deployment with Nginx, SSL, custom ports).

### 1. Management script (`manage.sh`)

- **Backend (OP_RETURN API)** and **frontend (Angular)** are both started and stopped by the script.
- **Ports**: Configurable via `APP_PORT` (frontend) and `OP_RETURN_PORT` (or `OP_RETURN_API_PORT`); both must match the ports in the Nginx config.
- **Commands**: `deploy`, `update`, `start`, `stop`, `restart`, `start-backend`, `start-frontend`, `stop-backend`, `stop-frontend`, `restart-backend`, `restart-frontend`, `nginx`, `status`, `logs`, `verify`, `diagnose`.
- **Logs**: Backend → `$LOG_DIR/backend.log`, frontend → `$LOG_DIR/app.log`. PID files: `backend/backend.pid`, `.opool-frontend.pid`.
- **Checks**: Placeholder check in Nginx config (no `YOUR_BACKEND_PORT` / `YOUR_FRONTEND_PORT` in `proxy_pass`). Diagnose command for 502 (port mismatch, backend/frontend not responding).

### 2. Nginx and SSL

- **Templates**: `docs/nginx-example.conf` (full HTTPS), `docs/nginx-http-only-for-certbot.conf` (obtain certificates before installing full config).
- **SSL**: Certificates must be obtained first (HTTP-only config or `certbot certonly --standalone`), then install the full config. Documented in DEPLOYMENT.md and README.
- **Placeholders**: `YOUR_DOMAIN`, `YOUR_BACKEND_PORT`, `YOUR_FRONTEND_PORT` must be replaced; script blocks deploy if proxy_pass still contains placeholders.

### 3. Backend (OP_RETURN API)

- **Start**: Via `manage.sh start-backend` or `start`; uses `OP_RETURN_PORT` / `OP_RETURN_API_PORT`; `.env` from `env.example` if missing.
- **Health**: `GET /health` returns `{"status":"ok","database":"connected"}` when DB is reachable.
- **Messages API**: `GET /api/v1/op-return/messages?limit=&offset=&sort=&search=` (pagination, sort, search). Fixed scoping bug: `messagesResult` declared in outer scope for use after transaction block.
- **Troubleshooting**: 500 on messages → check backend log; doc in BACKEND.md (table `messages`, columns, `pg_trgm`).

### 4. Frontend (Angular)

- **Start**: Via `manage.sh start-frontend` or `start`; binds to `127.0.0.1:$APP_PORT` (so Nginx can connect); optional `setsid` for detach; NODE_OPTIONS 2048 MiB by default.
- **Ready check**: Script waits until port is in LISTEN and `curl` returns HTTP 200 (up to 60×2 s).

### 5. Documentation

- **README.md**: Quick start, production deployment (domain + both ports), link to DEPLOYMENT.
- **docs/DEPLOYMENT.md**: Full deploy steps, SSL bootstrap (HTTP-only then certbot), backend+frontend env vars, 502/SSL troubleshooting, custom ports example.
- **docs/BACKEND.md**: API, DB requirements, 500 troubleshooting (messages endpoint).
- **docs/CONTEXT.md**: Stack, paths, API, conventions.

---

## Integration plan for publication

Use this as a checklist when preparing a release or onboarding a new deployer.

### Pre-publication

1. **Code and config**
   - [ ] No hardcoded test domains or hostnames in docs or scripts (use `mydomain.com` / `your-domain` / placeholders).
   - [ ] No test-only nginx or env files committed (e.g. `nginx-*-example.com` or instance-specific configs); keep only `docs/nginx-example.conf` and `docs/nginx-http-only-for-certbot.conf`.
   - [ ] `.env` and secrets never committed; `env.example` / `docs` templates only.

2. **Documentation**
   - [ ] README: prerequisites, quick start (frontend + backend), production deploy (domain + ports + SSL order), link to DEPLOYMENT.
   - [ ] DEPLOYMENT: SSL bootstrap, manage.sh commands (including backend/frontend), env vars, 502/SSL/500 troubleshooting.
   - [ ] BACKEND: API, DB/indexer requirements, 500 troubleshooting and log paths.
   - [ ] INTEGRATION.md (this file): functional summary + integration plan.

3. **Scripts**
   - [ ] `manage.sh`: deploy/update start both backend and frontend; accepts `OP_RETURN_PORT` and `OP_RETURN_API_PORT`; diagnose covers backend port and health.
   - [ ] Nginx placeholder check and clear error message when placeholders remain.

### Deployment (per environment)

1. Copy and customize Nginx: `docs/nginx-example.conf` → `nginx-<domain>.conf`; replace `YOUR_DOMAIN`, `YOUR_BACKEND_PORT`, `YOUR_FRONTEND_PORT`.
2. Obtain SSL certificates (HTTP-only config or certbot standalone); then install full Nginx config.
3. Set env: `DOMAIN`, `NGINX_SOURCE`, `APP_PORT`, `OP_RETURN_PORT` to match Nginx.
4. Run: `./manage.sh deploy` (or `start` after first deploy).
5. Verify: `./manage.sh status` and `./manage.sh verify`; test search and feed in the browser.

### Post-publication

- Keep DEPLOYMENT and BACKEND in sync with any new manage.sh options or API changes.
- Prefer generic examples (e.g. `mydomain.com`, `your-domain`) in all docs.
