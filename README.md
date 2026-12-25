# Niji Hub

A local-first, cloud-synced personal utility suite built with **Vue 3**, **Wefter**, and an **Express + SQLite** backend.

## Modules

- **Authenticator:** Cloud-synced 2FA (TOTP/HOTP) with encrypted secrets at rest, offline cache in hardware-backed storage (`@wefterjs/secure-storage`), biometric lock (`@wefterjs/biometric`), QR scanning (`@wefterjs/scanner`), and encrypted backups.
- **Money:** Personal finance & expense tracking with NPR/USD multi-currency accounts, contra currency loads, people lending/borrowing, subscriptions, Nepali calendar reports, and CSV export.

## Repository Structure

```text
Niji Hub/
├── backend/       # Express 5 + TypeScript + Drizzle ORM (SQLite) API
├── frontend/      # Vue 3 + Vite + Pinia + Tailwind CSS + Wefter native shell
├── bruno/         # Bruno API request collection
├── scripts/       # Local dev launcher
└── .github/
    └── workflows/
        ├── ci.yml         # Default GitHub runner: type-check, tests, web build
        └── build-apk.yml  # Manual custom runner: signed release APK using private creds repo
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

## CI/CD & Signed APK Pipeline

This repository is **public**, so CI and release builds are separated for security:

### 1. Automated Tests ([ci.yml](.github/workflows/ci.yml))
- Runs automatically on `push` and `pull_request` using GitHub's default `ubuntu-latest` runner.
- Executes `pnpm type-check`, `pnpm -C backend test`, `pnpm -C frontend test`, and `pnpm build`.
- Requires **no secrets**.

### 2. Manual Signed APK Build ([build-apk.yml](.github/workflows/build-apk.yml))
- Triggered **only manually** via **Actions → Build Signed Android APK → Run workflow** (`workflow_dispatch`), so pull requests never run on your private machine.
- Runs on your custom self-hosted runner labeled `[self-hosted, android]` (with Android SDK + JDK 17 installed).
- Pulls signing files and production env from a **private credentials repository** (`_creds/`), builds a signed release APK via `wefter build android --release --format apk`, uploads it as a downloadable GitHub Actions artifact, and deletes `_creds/` afterwards.

#### Required Setup in GitHub (Public Repo Settings)
1. **Repository Variable (`Settings → Secrets and variables → Actions → Variables`):**
   - `CREDS_REPO`: `<your-username>/<your-private-creds-repo>` (e.g. `SandipGhimire/niji-hub-creds`)
2. **Repository Secrets (`Settings → Secrets and variables → Actions → Secrets`):**
   - `CREDS_REPO_TOKEN`: Fine-grained PAT with **Contents: Read** access to your private credentials repo
   - `WEFTER_KEY_ALIAS`: Android keystore key alias
   - `WEFTER_KEYSTORE_PASSWORD`: Android keystore password
   - `WEFTER_KEY_PASSWORD`: Android key password
3. **Private Credentials Repo Layout:**
   ```text
   niji-hub-creds/
   ├── android/
   │   └── release.keystore
   └── frontend/
       └── .env.production   # e.g. VITE_API_URL=https://api.yourdomain.com
   ```
4. **Self-Hosted Runner:**
   - Register a GitHub Actions runner on your machine/VPS with labels `self-hosted, android`, Node 24, pnpm, JDK 17, and Android SDK (`ANDROID_HOME`).
