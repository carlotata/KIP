# KIP Security Architecture & Audit Notes

## Implemented Controls
1. **Authentication (`apps/api/src/modules/auth`)**:
   - Argon2id password hashing (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 4`).
   - Short-lived JWT access tokens (15m) paired with rotating, SHA-256-hashed refresh token families.
   - Refresh token replay/reuse detection revokes the entire token family immediately.
   - Account enumeration mitigation: generic login error messages + dummy Argon2 verification on unknown emails.
2. **Authorization & IDOR Prevention (`apps/api/src/modules/sync`)**:
   - Server-side `userId` extracted solely from verified JWT `sub` claim.
   - Cross-user entity overwrite attempts are rejected with `Forbidden`.
3. **Input Validation & Transport Hardening**:
   - Strict Zod schemas (`@kip/validation`) validate coordinates, arrival configs, auth credentials, sync batches, and AI tool arguments.
   - NestJS `helmet`, explicit CORS allowlist, 1 MB JSON body limit, and global rate limiting (`@nestjs/throttler`).
4. **Mobile Secret & Storage Hygiene**:
   - Auth tokens stored exclusively in hardware-backed `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`).
   - No privileged API keys or database credentials in `apps/mobile` or `EXPO_PUBLIC_*`.
   - Offline region and AI model files require SHA-256 checksum verification before activation.
5. **AI Tool Sandboxing**:
   - Strict 8-tool allowlist; no raw SQL, filesystem, shell, or network tools exposed to the local LLM.
   - Hidden chain-of-thought (`<think>`, `<reasoning>`) stripped before UI display.
6. **Location Privacy**:
   - Activities default to `private`.
   - `applyPrivacyZones` trims start/end coordinates inside user-configured home/work privacy circles before social sharing.

## Remaining Risks & Production Hardening Checklist
- **SQLCipher At-Rest Encryption**: Enable `useSQLCipher: true` in native Expo builds and derive the encryption key from device Keychain/Keystore before production release.
- **Persistent Prisma Store Wiring**: `AuthService` and `SyncService` currently keep clean in-memory repositories for zero-infra unit tests; connect them to `PrismaService` against Neon PostgreSQL / PostGIS before deploying to production.
- **Signed Manifests**: Sign offline region and GGUF model manifests (Ed25519) so `expectedSha256` values cannot be tampered with in transit.
- **Dependency Auditing**: Run `pnpm audit` in CI on every release.
