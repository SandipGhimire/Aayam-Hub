# Aayam Hub

A local-first, cloud-synced personal utility suite built with **Vue 3**, **Wefter**, and an **Express + SQLite** backend.

## Modules

- **Authenticator:** Cloud-synced 2FA (TOTP/HOTP) with encrypted secrets at rest, offline cache in hardware-backed storage (`@wefterjs/secure-storage`), biometric lock (`@wefterjs/biometric`), QR scanning (`@wefterjs/scanner`), and encrypted backups.
- **Money:** Personal finance & expense tracking with NPR/USD multi-currency accounts, contra currency loads, people lending/borrowing, subscriptions, Nepali calendar reports, and CSV export.

## Repository Structure

```text
Aayam Hub/
├── backend/       # Express 5 + TypeScript + Drizzle ORM (SQLite) API
├── frontend/      # Vue 3 + Vite + Pinia + Tailwind CSS + Wefter native shell
├── bruno/         # Bruno API request collection
├── scripts/       # Local dev launcher
└── .github/
    └── workflows/
        └── ci.yml         # Default GitHub runner: type-check, tests, web build
```

## Quick Start

```bash
# Install all workspace dependencies
pnpm install

# Seed database / configure user
pnpm user:set

# Run backend + web dev server
pnpm dev:web

# Or run backend + Android Wefter dev app
pnpm dev
```

## Testing & Type-Checking

```bash
# Type-check both backend and frontend
pnpm type-check

# Run all backend and frontend tests
pnpm test

# Build frontend production bundle
pnpm build
```

## CI

[ci.yml](.github/workflows/ci.yml) runs automatically on `push` and `pull_request` using GitHub's default `ubuntu-latest` runner (`pnpm type-check`, `pnpm -C backend test`, `pnpm -C frontend test`, and `pnpm build`).
