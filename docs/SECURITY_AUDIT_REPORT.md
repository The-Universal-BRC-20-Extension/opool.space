# Security Audit Report

**Date**: 2025-03-07  
**Project**: opool.space (Angular Frontend + Express Backend)

---

## Current Vulnerabilities (npm audit)

### Frontend

**Total**: 16 vulnerabilities (9 low, 7 high)

#### High Severity (7)

| Package | Range | Advisory | Impact |
|---------|-------|----------|--------|
| **@omnisat/lasereyes-core** | ≤0.0.83 | @oyl/sdk, bip32, crypto-browserify, valibot | ReDoS, elliptic crypto risk |
| **axios** | 1.0.0 - 1.13.4 | GHSA-4hjh-wcwx-xvwj, GHSA-43fc-jf86-j433 | DoS |
| **elliptic** | * | GHSA-848j-6mx2-7j84 | Crypto primitive risk |
| **valibot** | 0.31.0 - 1.1.0 | GHSA-vqpr-j7v3-hqw9 | ReDoS in EMOJI_REGEX |

**Source packages**: @omnisat/lasereyes-core (wallet, OP_RETURN), sats-connect (wallet integration), bip32, @orangecrypto/orange-connect.

#### Low Severity (9)

| Package | Issue |
|---------|-------|
| @orangecrypto/orange-connect | valibot |
| @oyl/sdk | @sadoprotocol/ordit-sdk, bip322-js |
| @sadoprotocol/ordit-sdk | bitcoinjs-message |
| @sats-connect/core | axios, valibot |
| bip32 | valibot |
| bip322-js | bitcoinjs-message, elliptic, secp256k1 |
| browserify-sign | elliptic |
| create-ecdh | elliptic |
| crypto-browserify | browserify-sign, create-ecdh |
| secp256k1 | elliptic |
| sats-connect | @sats-connect/core, valibot |

---

### Backend

**Total**: 0 vulnerabilities

---

## Architecture Notes

- **mempool.js / liquid.js**: Loaded from CDN in API docs (`https://mempool.space/mempool.js`, `https://liquid.network/liquid.js`). No local bundle.
- **Opool-specific dependencies**: @omnisat/lasereyes-core, sats-connect, and related packages are used for wallet and OP_RETURN features. These are not present in the upstream mempool project.

---

## Remediation Options

| Vulnerability | Options |
|---------------|---------|
| **@omnisat/lasereyes-core** | Test downgrade to 0.0.28 (breaking); or wait for upstream fix |
| **sats-connect** (axios) | Upgrade when upstream addresses axios vulnerability |
| **valibot, elliptic** | Resolved via lasereyes downgrade or upstream updates |

## Important: Avoid `npm audit fix --force`

Do **not** use `npm audit fix --force`. It can upgrade packages to incompatible major versions (e.g. Angular 21), create mixed Angular versions, and break the build. Review vulnerabilities individually and follow phased upgrades instead.

---

## References

- [Angular Security Advisories](https://github.com/advisories?query=angular)
- [npm audit documentation](https://docs.npmjs.com/cli/v8/commands/npm-audit)
- [Mempool Frontend - GitHub](https://github.com/mempool/mempool/tree/master/frontend)
