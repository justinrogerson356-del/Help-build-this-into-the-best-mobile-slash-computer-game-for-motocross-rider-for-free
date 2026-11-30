# Security Specification — APEX MX

## 1. Data Invariants
1. **User Profile Ownership & PII Isolation**: `/users/{userId}` contains rider `email` (PII) and career totals. Only the authenticated owner (`request.auth.uid == userId` with `email_verified == true`) may `get`, `create`, `update`, or `delete` their profile. Blanket `list` on `/users` is denied.
2. **Subcollection Master Gate**: `/users/{userId}/setups/{setupId}` and `/users/{userId}/career/{sessionId}` belong strictly to `/users/{userId}`. Every write validates `ownerId == request.auth.uid`, `userId == request.auth.uid`, and parent profile existence via `exists(...)` (or `get(...)`).
3. **Public Leaderboard Integrity**: `/lapRecords/{recordId}` is readable by any authenticated user (`get` and bounded `list`) to display track records, contains zero PII (no `email`), and may only be created or deleted by the authenticated rider matching `userId == request.auth.uid` with verified lap bounds (`lapTimeMs >= 15000 && lapTimeMs <= 3600000`). Updates to immutable lap records are denied.
4. **Server Timestamp Integrity**: `createdAt` and `updatedAt` must equal `request.time`, and `createdAt` / `uid` / `ownerId` / `userId` are immutable on updates.
5. **Strict Key & ID Hardening**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars). Every document enforces exact `keys().hasAll(...) && keys().hasOnly(...)` and bounded string sizes.

## 2. Dirty Dozen Adversarial Payloads (All Expected: PERMISSION_DENIED)
1. **Unauthenticated Write**: Create `/lapRecords/rec1` with `request.auth == null`.
2. **Cross-User Profile Read (PII Leak)**: Authenticated user `uid_b` attempts `get` on `/users/uid_a`.
3. **Cross-User Profile Spoof**: Authenticated user `uid_b` creates `/users/uid_a` with `uid: "uid_a"`.
4. **Unverified Email Bypass**: Authenticated user with `email_verified: false` attempts to create `/users/uid_a`.
5. **Shadow / Ghost Field Injection**: Create `/users/uid_a` with valid fields plus `"isAdmin": true`.
6. **Immutable Field Mutation**: Update `/users/uid_a` changing `createdAt` or `uid`.
7. **ID Poisoning**: Create `/lapRecords/${'x'.repeat(200)}` (exceeds 128 char limit or invalid characters `rec/1`).
8. **Type / Value Poisoning**: Update `/users/uid_a/setups/s1` setting `forkSpringRate: "invalid"` or `plasticsColor: "not-a-hex"`.
9. **Client Timestamp Spoofing**: Create `/lapRecords/rec2` with client-supplied `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
10. **Impossible Lap Time Injection**: Create `/lapRecords/rec3` with `lapTimeMs: 10` (below physical 15s floor).
11. **Leaderboard Tampering (Update)**: Owner attempts to `update` `/lapRecords/rec1` to lower `lapTimeMs`.
12. **Blanket Users List Scraping**: Authenticated user executes `list` on `/users`.
