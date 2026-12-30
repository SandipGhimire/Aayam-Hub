# Aayam Hub Frontend

Vue 3 + TypeScript + Vite + Tailwind CSS + Pinia frontend packaged for Android & iOS using **Wefter**.

## Wefter Plugins Used

Configured in [wefter.config.json](./wefter.config.json):
- `@wefterjs/app`, `@wefterjs/background`, `@wefterjs/biometric`, `@wefterjs/clipboard`, `@wefterjs/dialog`, `@wefterjs/haptics`, `@wefterjs/network`, `@wefterjs/notifications`, `@wefterjs/push-notification`, `@wefterjs/scanner`, `@wefterjs/secure-storage`, `@wefterjs/share`, `@wefterjs/storage`

## Scripts

```bash
# Web dev server
pnpm dev:web

# Android dev with live reload
pnpm dev

# iOS dev with live reload
pnpm ios

# Type-check & build web bundle
pnpm build

# Sync web bundle + native plugins into .wefter/native
pnpm sync

# Run unit tests (Vitest)
pnpm test
```

## Building a Signed Release APK Locally

```bash
export WEFTER_KEYSTORE_PATH=/path/to/release.keystore
export WEFTER_KEY_ALIAS=my-key
export WEFTER_KEYSTORE_PASSWORD=...
export WEFTER_KEY_PASSWORD=...

pnpm exec wefter sync android --env production
pnpm exec wefter build android --release --format apk --env production
```
