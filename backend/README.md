# Aayam Hub Backend

Express 5 + TypeScript REST API backed by SQLite and Drizzle ORM.

## Features

- **Auth (`/api/auth`):** Username/password sign-in, JWT access + rotating refresh tokens with reuse detection, and rate limiting.
- **Authenticator (`/api/authenticator`):** Workspaces and 2FA accounts with AES-256-GCM encrypted secrets at rest and delta sync.
- **Money (`/api/money`):** Accounts (NPR & USD), people, categories, transactions (income, expense, contra, give, take, correction), subscriptions, and delta sync (`?after=`).

## Scripts

```bash
# Development server (watch mode)
pnpm dev

# Production server
pnpm start

# Type-check
pnpm type-check

# Run test suite (node:test)
pnpm test

# Database migrations & user setup
pnpm db:migrate
pnpm user:set
```

## Environment Variables

Copy `.env.example` to `.env` and configure `PORT`, `JWT_SECRET`, `ENCRYPTION_KEY`, `DATABASE_URL`, and `CORS_ORIGINS`.
