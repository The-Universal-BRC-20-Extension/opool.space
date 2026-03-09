# Testing Guide - opool.space Dev Setup

This guide explains how to run and test the opool frontend with the OP_RETURN API on a specific port (e.g. 21819).

## Quick Start (Port 21819)

### 1. Start the OP_RETURN backend

The frontend proxies `/api/v1/op-return/*` to the backend. **The backend must be running** or you will get 504 Gateway Timeout.

```bash
cd backend
# Ensure .env exists with DB credentials (see backend/README.md)
npm start
# Backend runs on http://localhost:3000
```

Verify: `curl http://localhost:3000/health` → `{"status":"ok","database":"connected"}`

### 2. Start the frontend

```bash
# From project root
npm run serve:dev
# Frontend runs on http://localhost:21819
```

Or with a custom port:

```bash
npm run serve:local-prod -- --port 4200
# Or any port you need
npm run serve:local-prod -- --port 12345
```

### 3. Test

- **Frontend**: http://localhost:21819/
- **Mempool status**: Should show "online" (API proxied to mempool.space)
- **OP_RETURN feed**: http://localhost:21819/op_return
- **OP_RETURN API**: http://localhost:21819/api/v1/op-return/messages?limit=5

## Configuration Summary

| Config           | Proxy file              | Mempool API target | OP_RETURN target | Default port |
|------------------|-------------------------|---------------------|------------------|--------------|
| `local`          | proxy.conf.local.js     | localhost:8999      | localhost:3000   | 4200         |
| `local-prod`     | proxy.conf.js           | mempool.space       | localhost:3000   | 4200         |
| `serve:dev`      | proxy.conf.js           | mempool.space       | localhost:3000   | **21819**    |

## Troubleshooting

### 504 Gateway Timeout on OP_RETURN

- **Cause**: Backend not running, or DB query too slow.
- **Fix**:
  1. Start the backend: `cd backend && npm start`
  2. Check PostgreSQL is running and `.env` has correct credentials
  3. Proxy timeout is 60s; if queries exceed that, optimize DB indexes (see backend docs)

### Page shows "offline" (mempool status)

- **With `local-prod` / `serve:dev`**: Mempool API goes to mempool.space. If you see "offline":
  - Check network connectivity to mempool.space
  - mempool.space may rate-limit; try again later
- **With `local`**: Mempool API goes to localhost:8999. You need a local mempool backend running on port 8999.

### Custom port

```bash
npm run serve:local-prod -- --port 21819
# or
npm run serve:dev   # already uses 21819
```

### Custom OP_RETURN backend port

If your backend runs on a different port (e.g. 3003):

```bash
OP_RETURN_API_PORT=3003 npm run serve:dev
```

## Reference: opool_space

For a full production-like setup (backend + frontend + nginx), see `~/dev/opool_space`:

- `start-services.sh` – starts backend (3000) and Angular (4201)
- `PORT-INFO.md` – port mapping
- `QUICK-START-DEMO.md` – deployment guide
