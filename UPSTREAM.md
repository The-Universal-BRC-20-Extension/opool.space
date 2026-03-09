# Fork Notice

This project is forked from [mempool/mempool](https://github.com/mempool/mempool).

## Divergence

- **Upstream**: [mempool/mempool](https://github.com/mempool/mempool)
- **Divergence point**: See git history for exact commit; this fork adds OP_RETURN search and backend API
- **Main additions**:
  - OP_RETURN search UI and feed
  - OP_RETURN API backend (Node.js/Express, PostgreSQL)
  - Proxy route `/api/v1/op-return/**` to local backend
  - PostgreSQL `messages` table (schema in opool_indexer repo), GIN trigram indexes

## Sync Strategy

See [docs/MEMPOOL_SYNC_DISCUSSION.md](docs/MEMPOOL_SYNC_DISCUSSION.md) for merge/rebase strategy, conflict hotspots, and automation options.
