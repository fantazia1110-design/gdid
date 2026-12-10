# BRAVO ERP 2027 — Industrial Manufacturing ERP & Multi-Tenant SaaS Platform

نظام **ERP** صناعي وتجاري ومحاسبي متكامل (**Multi-Tenant SaaS + Licensed Software**) متخصص في:
- **قسم المنظفات (Detergents — Blue)**
- **قسم مستحضرات التجميل (Cosmetics — Purple)**
- **قسم العطور (Perfumes — Gold)**

## Architecture Overview

- **`packages/core`** (`@bravo/core`): UI-agnostic pure domain logic — exact `Decimal.js` arithmetic, dimension-safe UoM engine (`mg, g, kg, ml, l, cm3, pcs, pack, carton, m, m2`) that rejects direct mass↔volume conversions and only uses explicitly specified package weights/volumes, `scrypt`/`HMAC`/`AES-256-GCM`/`Ed25519` crypto, 15-day offline-grace license verifier with clock-rollback detection, RBAC (9 system roles × 12 actions), formulation scaling & version diff, 14-metric Costing Engine, double-entry journal validator, 6 luxury themes, 10 Central Settings Engine schemas, AR/EN/FR localization + Western/Arabic-Indic numerals.
- **`packages/db`** (`@bravo/db`): Dual-driver PostgreSQL via Drizzle ORM (`@electric-sql/pglite` embedded PostgreSQL 17.5 for zero-setup dev/single-node + `pg` for production PostgreSQL clusters). **Strict multi-tenant database-per-tenant isolation** with a single `public` schema inside every tenant DB (`bravo_tenant_<slug>`), plus one Central Control DB (`bravo_central`). Includes `LocalEncryptedSqliteStore` powered by Node 22 built-in `node:sqlite` + `AES-256-GCM`.
- **`packages/services`** (`@bravo/services`): 18 decoupled application services (`auth`, `control-plane`, `inventory`, `formulation`, `costing`, `accounting`, `manufacturing`, `qc`, `purchasing`, `sales`, `partners`, `sync`, `backup`, `update-center`, `settings`, `reports`, `courses`).
- **`apps/web`**: Next.js 15 + React 19 + Tailwind CSS v4 full-stack app with **24 versioned `/api/v1/*` REST API routes** and **17 interactive responsive views** (distinct Desktop sidebar `≥1024px`, Tablet icon rail `600–1023px`, Mobile bottom nav + drawer `<600px`, tested across `320px`–`2560px`).
- **`apps/desktop`**: Electron Windows Desktop wrapper (`electron-builder.yml` NSIS Setup `.exe`, preload IPC, encrypted local vault, `electron-updater`).
- **`apps/mobile`**: Capacitor mobile/tablet wrapper for Android, iOS, and iPadOS (`capacitor.config.ts`, `src/native-bridge.ts`).
- **`.github/workflows/`**: CI verification (`ci.yml`) and multi-platform release & code-signing workflow (`release.yml`).
- **`docs/`**: Architecture blueprint, database schema & ERDs, module boundaries, offline sync & 15-day license spec, Update Center spec.

## Quick Start

```bash
npm install
npm run seed        # Seeds Central Control DB + 3 isolated tenant PostgreSQL DBs
npm run typecheck   # Strict TypeScript check across all packages & web app
npm test            # Run Vitest unit + integration + isolation + sync tests
npm run dev         # Start live web server on http://0.0.0.0:3000
npm run build       # Production Next.js build
```

## Seeded Reference Sandbox Accounts

Password defaults to `process.env.BRAVO_SEED_PASSWORD` (`Bravo@2027!` in sandbox). **Never reuse default passwords in production.**

| Role | Email | Isolated Tenant DB | Plan |
| --- | --- | --- | --- |
| Platform Super Admin | `owner@bravo-erp.com` | All DBs + Control Plane | Super Admin |
| Tenant Admin | `admin@bravo-elite.com` | `bravo-elite` | Enterprise Annual (15 seats) |
| Production Manager | `production@bravo-elite.com` | `bravo-elite` | RBAC |
| Tenant Admin (Isolated) | `director@elegance-maison.sa` | `elegance-maison` | Pro Lifetime (8 seats, `ELG-OUD-999`) |
| Near-Expiry Tenant | `ops@nile-detergents.eg` | `nile-detergents` | Growth Monthly (5 seats, expires in 5d) |

## Native Installers Note

Windows `.exe` (NSIS), Android `.apk`/`.aab`, and iOS/iPadOS `.ipa` binary builds require native OS runners/SDKs (`windows-latest` with code-signing certificate, Android SDK/Gradle, and `macos-latest` with Xcode). Run them via `.github/workflows/release.yml` or on the corresponding target platform.
