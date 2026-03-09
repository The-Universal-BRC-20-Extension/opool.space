# OP_RETURN API Backend

Node.js/Express backend serving OP_RETURN data from PostgreSQL. Reads from a `messages` table populated by a separate indexer.

**Full documentation**: [docs/BACKEND.md](../docs/BACKEND.md) | [docs/INDEXING.md](../docs/INDEXING.md)

## Quick Start

```bash
npm install
cp env.example .env
# Edit .env with your DB credentials (same DB as indexer)
npm start
```

Server runs on port 3000 by default (`OP_RETURN_API_PORT` env var).

**Note**: Schema and data are created by the indexer. See [docs/INDEXING.md](../docs/INDEXING.md).
