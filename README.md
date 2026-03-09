# opool.space

[opool.space](https://opool.space) is a fork of [mempool.space](https://mempool.space) with native **OP_RETURN search** on Bitcoin. It provides a blockchain explorer with full-text search over Bitcoin OP_RETURN messages.

## Features

- **Mempool.space base**: All mempool.space features (mempool visualization, blocks, transactions, addresses)
- **OP_RETURN search**: Full-text search over Bitcoin OP_RETURN messages
- **OP_RETURN feed**: Paginated browse of indexed messages with preview (images, text)
- **Detail view**: Per-message view with navigation, raw data, and metadata

## Architecture

```
Angular 20 Frontend  →  Nginx/Proxy  →  mempool.space API (blocks, txs, etc.)
                                    →  OP_RETURN Backend (Node.js + PostgreSQL)
```

## Quick Start

### Prerequisites

- Node.js 20+
- PostgreSQL 14+ (for OP_RETURN backend)
- Angular CLI: `npm install -g @angular/cli@20`

### 1. Frontend

```bash
npm install
npm run generate-config
npm run serve:dev
# Open http://localhost:21819
```

### 2. OP_RETURN Backend (required for search/feed)

```bash
cd backend
cp env.example .env
# Edit .env with PostgreSQL credentials
npm install
npm start
# Backend runs on http://localhost:3000
```

See [docs/BACKEND.md](docs/BACKEND.md) for full backend setup (schema, indexes, nginx).

### 3. Production Deployment

**Required:** Replace domain and ports in the Nginx config. **SSL certificates must exist before** you install the full config (see [DEPLOYMENT.md](docs/DEPLOYMENT.md) for the HTTP-only bootstrap).

```bash
cp docs/nginx-example.conf nginx-mydomain.conf
sed -i 's/YOUR_DOMAIN/mydomain.com/g' nginx-mydomain.conf
sed -i 's/YOUR_BACKEND_PORT/3000/g' nginx-mydomain.conf
sed -i 's/YOUR_FRONTEND_PORT/4200/g' nginx-mydomain.conf

# Obtain certificates first (use docs/nginx-http-only-for-certbot.conf then certbot certonly --webroot)
# Then:
export DOMAIN=mydomain.com
export NGINX_SOURCE=nginx-mydomain.conf
./manage.sh deploy
```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for full deployment guide.

### 4. Development

- **Frontend on custom port**: `npm run serve:local-prod -- --port 4200`
- **Backend on custom port**: `OP_RETURN_API_PORT=3003 npm run serve:dev`
- **Testing**: See [docs/TESTING.md](docs/TESTING.md)

## Documentation

| Document | Description |
|----------|-------------|
| [docs/BACKEND.md](docs/BACKEND.md) | Backend API setup, PostgreSQL, indexes |
| [docs/INDEXING.md](docs/INDEXING.md) | Indexer (opool_indexer repo), schema requirements |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Production deployment, nginx, SSL |
| [docs/INTEGRATION.md](docs/INTEGRATION.md) | Functional summary and integration plan for publication |
| [docs/TESTING.md](docs/TESTING.md) | Dev setup, troubleshooting |
| [docs/DNS.md](docs/DNS.md) | DNS configuration (Namecheap example) |
| [UPSTREAM.md](UPSTREAM.md) | Fork notice, mempool.space sync |

## Differences from mempool.space

- **OP_RETURN API**: `/api/v1/op-return/messages`, `/:op_return_number`, `/tx/:txid`, `/preview`
- **Backend**: Separate Node.js/Express service with PostgreSQL
- **Indexing**: OP_RETURN data is indexed by a separate service (see [docs/INDEXING.md](docs/INDEXING.md))

## License

AGPL-3.0 (aligned with mempool.space)
