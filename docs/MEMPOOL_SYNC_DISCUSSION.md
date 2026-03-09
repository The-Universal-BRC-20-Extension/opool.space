# Mempool Upstream Sync Strategy

This document discusses how to stay up-to-date with the [mempool/mempool](https://github.com/mempool/mempool) upstream. It can be moved to a wiki or separate repo once decisions are finalized.

## Merge vs. Rebase

- **Rebase**: Keeps linear history; use when syncing small, focused updates
- **Merge**: Preserves merge commits; use when bringing in large upstream releases
- **Recommendation**: Merge for major releases (e.g. Angular upgrades), rebase for minor fixes

## Conflict Hotspots

When pulling from mempool upstream, watch for conflicts in:

1. **OP_RETURN components**: `src/app/components/op-return/`, `op-return-search-bar/`
2. **Proxy config**: `proxy.conf.js`, `proxy.conf.local.js` – OP_RETURN route must stay before generic `/api/**`
3. **Routing**: `src/app/app-routing.module.ts` – OP_RETURN routes
4. **Angular config**: `angular.json` – serve configurations, build options

## Manual Sync Checklist

After pulling mempool changes:

- [ ] `npm install` (frontend + backend)
- [ ] `npm run build` succeeds
- [ ] OP_RETURN feed loads at `/op_return`
- [ ] Search returns results
- [ ] Proxy routes `/api/v1/op-return/*` to backend
- [ ] No regressions in mempool.space features (blocks, transactions, etc.)

## Automation Options

### Dependabot

Dependabot is configured in `.github/dependabot.yml` for npm (frontend and backend), with weekly updates and grouping for Angular and mempool packages.

### Upstream Sync Workflow (Optional)

A GitHub Action could:

1. `git fetch upstream` (mempool/mempool)
2. Open a draft PR with merge from `upstream/main`
3. Run tests and build

Document which automations are enabled in this file.

## Adding Upstream Remote

```bash
git remote add upstream https://github.com/mempool/mempool.git
git fetch upstream
```
