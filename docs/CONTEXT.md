# opool.space - Project Context

## Purpose and Scope

**opool.space** is a fork of [mempool.space](https://mempool.space) with native OP_RETURN search on Bitcoin. It provides:

- Full mempool.space functionality (mempool visualization, block explorer, etc.)
- OP_RETURN feed: search and browse Bitcoin OP_RETURN messages
- OP_RETURN mint: create inscriptions via LaserEyes integration

## Stack

- **Frontend**: Angular 20, Bootstrap 4, ECharts
- **Backend**: Node.js, Express, PostgreSQL
- **Proxy**: Nginx (production), webpack-dev-server proxy (development)
- **APIs**: mempool.space (mempool data), whitenode.co (Lightning), custom OP_RETURN API

## Key Paths

| Path | Purpose |
|------|---------|
| `src/app/` | Angular components, services, interfaces |
| `src/app/components/op-return/` | OP_RETURN feed, card, detail components |
| `src/app/services/op-return-api.service.ts` | HTTP client for OP_RETURN API |
| `backend/src/index.js` | OP_RETURN API (Express) |
| `proxy.conf.js` | Dev proxy: routes `/api/v1/op-return/*` to backend |
| `proxy.conf.local.js` | Local dev: mempool API to localhost:8999, OP_RETURN to localhost:3000 |

## Domain Knowledge

- **OP_RETURN**: Bitcoin transaction output type 6 (OP_RETURN) for arbitrary data
- **op_return_number**: Sequential integer ID for each message in the DB
- **GIN trigram indexes**: PostgreSQL `pg_trgm` for fast ILIKE search on `decoded_text`, `raw_data_hex`
- **mempool.space API**: External API for blocks, transactions, mempool stats

## API

**OP_RETURN endpoints** (backend on port 3000):

- `GET /api/v1/op-return/messages?limit=&offset=&sort=&search=` - Paginated list
- `GET /api/v1/op-return/:op_return_number` - Message by number
- `GET /api/v1/op-return/tx/:txid` - Message by transaction ID
- `GET /api/v1/op-return/:op_return_number/preview` - Image or raw data
- `GET /health` - Health check

## Database

- **PostgreSQL** `messages` table
- Schema and indexes: Created by the **indexer** (separate repo), not by opool backend
- Backend only reads; see [docs/INDEXING.md](INDEXING.md) for schema requirements
- Trigram indexes: `idx_decoded_text_trgm`, `idx_raw_data_hex_trgm`

## Conventions

- **English only**: Code, comments, documentation
- **No hardcoded paths**: Use `$(pwd)` or `$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)` in scripts
- **Env-based config**: `.env` for backend, `mempool-frontend-config.json` for frontend (optional)

## Useful Skill Triggers

- "OP_RETURN", "op_return", "OP_RETURN feed"
- "mempool fork", "mempool.space"
- "backend API", "op-return-api"
- "search index", "trigram", "decoded_text"
