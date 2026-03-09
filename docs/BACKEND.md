# OP_RETURN API Backend

Backend API serving OP_RETURN data from PostgreSQL. Used by the opool.space frontend for search and message display.

## Prerequisites

- Node.js 18+
- PostgreSQL 14+ with `pg_trgm` extension
- **Pre-populated `messages` table** – schema and data are created by the [indexer](INDEXING.md), not by this repo

## Installation

```bash
cd backend
npm install
```

## Configuration

1. Copy the environment template:
```bash
cp env.example .env
```

2. Edit `.env` with your database credentials:
```env
DB_HOST=localhost
DB_PORT=5432
DB_USER=mempool
DB_PASSWORD=<YOUR_PASSWORD>
DB_NAME=mempool
OP_RETURN_API_PORT=3000
NODE_ENV=production
```

## Database

The backend **reads** from a PostgreSQL `messages` table. It does not create the schema or indexes.

- **Schema and indexes**: Created by the indexer (see [docs/INDEXING.md](INDEXING.md))
- **Required columns**: `op_return_number`, `txid`, `decoded_text`, `raw_data_hex`, `created_at`, etc.
- **Required indexes**: `idx_decoded_text_trgm`, `idx_raw_data_hex_trgm`, `idx_op_return_number_desc` (for fast search and pagination)

For development with an empty DB, you need to run an indexer or create the schema manually (schema definition lives in the indexer repo).

## Start

**Development:**
```bash
npm run dev
```

**Production:**
```bash
npm start
```

Server runs on port 3000 by default (configurable via `OP_RETURN_API_PORT`).

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check (DB connectivity) |
| GET | `/api/v1/op-return/messages` | Paginated message list |
| GET | `/api/v1/op-return/:op_return_number` | Message by number |
| GET | `/api/v1/op-return/tx/:txid` | Message by transaction ID |
| GET | `/api/v1/op-return/:op_return_number/preview` | Preview (image or raw data) |

### Query Parameters (messages)

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `limit` | int | 20 | Max 100 |
| `offset` | int | 0 | Pagination offset |
| `sort` | string | newest | `oldest` or `newest` |
| `search` | string | - | Search term (min 2 chars) |

### Example Requests

```bash
# Health check
curl http://localhost:3000/health

# List messages (first 20)
curl http://localhost:3000/api/v1/op-return/messages

# Search
curl "http://localhost:3000/api/v1/op-return/messages?search=hello&limit=10"

# Message by number
curl http://localhost:3000/api/v1/op-return/1

# Preview (image)
curl http://localhost:3000/api/v1/op-return/1/preview
```

## Nginx Configuration

Add the OP_RETURN route **before** the generic `/api/` location. See [docs/nginx-example.conf](nginx-example.conf) for full template.

```nginx
location /api/v1/op-return/ {
    proxy_pass http://localhost:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 60;
    proxy_send_timeout 60;
}
```

## Troubleshooting

### 500 Internal Server Error on /api/v1/op-return/messages

The request reaches the backend but the handler throws (DB error, missing table, etc.). **Check the backend log** for the real error:

```bash
# If manage.sh started the backend (default log location)
tail -80 /var/log/your-domain/backend.log
# Or from project root:
tail -80 backend/backend.log
```

**Common causes:**

1. **Table `messages` does not exist** – The backend only reads; the schema is created by the [indexer](INDEXING.md). Create the table and indexes, or run the indexer.
2. **Wrong DB credentials** – Check `backend/.env`: `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`. Test with `curl http://127.0.0.1:3333/health` (must return OK and DB connected).
3. **Missing columns** – The table must have at least: `op_return_number`, `txid`, `decoded_text`, `raw_data_hex`, `created_at`, and the other columns used in the queries (see backend code).
4. **Extension `pg_trgm` missing** – Required for search. In PostgreSQL: `CREATE EXTENSION IF NOT EXISTS pg_trgm;`

### Connection refused

- Verify PostgreSQL is running: `sudo systemctl status postgresql`
- Check `.env` credentials
- Test: `curl http://localhost:3000/health`

### Empty or slow search

- Ensure the indexer has populated the `messages` table
- Required indexes: `idx_decoded_text_trgm`, `idx_raw_data_hex_trgm` (created by indexer)
- Run `ANALYZE messages;` after bulk imports (in indexer/DB maintenance)

### 504 Gateway Timeout

- Backend may be slow on first query (cold start)
- Increase nginx `proxy_read_timeout`
