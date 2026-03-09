# OP_RETURN Indexing

OP_RETURN data displayed by opool.space is indexed by a **separate indexing service**. This document describes the integration and what the indexer must provide.

## Architecture

```
Bitcoin Blockchain → Indexer Service → PostgreSQL (messages table)
                                              ↓
opool.space Backend (Express) ← reads from same DB
```

The opool.space backend connects to the same PostgreSQL database that the indexer populates. No indexer is included in this repository.

## Indexer Responsibilities

The indexer **must**:

1. **Create the `messages` table** – schema compatible with the backend's queries
2. **Create search indexes** – GIN trigram for fast ILIKE search
3. **Populate the table** – extract OP_RETURN outputs from Bitcoin blocks

### Required Schema (messages table)

The backend expects at least these columns:

| Column | Type | Purpose |
|--------|------|---------|
| `op_return_number` | bigint | Sequential ID, used for pagination and detail view |
| `txid` | text | Transaction ID |
| `vout_index` | int | Output index in transaction |
| `block_height` | bigint | Block height |
| `decoded_text` | text | Decoded message (for text search) |
| `raw_data_hex` | text | Raw hex (for hex search) |
| `mime_type` | text | MIME type (e.g. image/png) |
| `is_human_readable` | boolean | Whether decoded_text is human-readable |
| `created_at` | timestamptz | Creation time |
| `timestamp` | timestamptz | Block timestamp (optional) |

### Required Indexes

For optimal search performance:

- `idx_decoded_text_trgm` – GIN trigram on `decoded_text` (ILIKE search)
- `idx_raw_data_hex_trgm` – GIN trigram on `raw_data_hex` (optional)
- `idx_op_return_number_desc` – for `ORDER BY op_return_number DESC` pagination

### Extension

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
```

## opool_indexer Repository

The indexer is hosted in the **opool_indexer** repository, published and linked alongside this repo.

### Repository Structure

```
opool_indexer/
├── README.md           # Purpose, architecture, setup
├── package.json       # or requirements.txt (Python)
├── .env.example       # DB connection, Bitcoin RPC (if any)
├── src/
│   ├── indexer.js     # or indexer.py
│   ├── schema.sql     # messages table + indexes
│   └── config.js
├── docs/
│   ├── SETUP.md
│   └── MAINTENANCE.md  # ANALYZE, index health, monitoring
└── scripts/
    ├── run-continuous.sh
    └── verify-sync.sh
```

### Documentation to Include

- **Purpose**: Index Bitcoin blocks, extract OP_RETURN outputs, insert into PostgreSQL `messages` table
- **Schema**: Full `CREATE TABLE` and `CREATE INDEX` statements
- **Sync modes**: Continuous (follow chain tip) vs. backfill
- **Maintenance**: `ANALYZE messages`, index monitoring, log rotation
- **Integration**: Same DB host, user, database; configure via `.env`

## Integration Steps

1. Set up PostgreSQL
2. Run the indexer (from its own repo) to create schema, indexes, and populate `messages`
3. Configure opool backend `.env` with the same DB connection
4. Start opool backend; it will read from the populated `messages` table

## Maintenance

- Run `ANALYZE messages` periodically for query optimization
- Monitor index health (e.g. `idx_decoded_text_trgm` validity)
- See [docs/BACKEND.md](BACKEND.md) for backend troubleshooting
