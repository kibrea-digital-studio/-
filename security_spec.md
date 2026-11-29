# Security Specification — বন্ধুদের সঞ্চয় ও সমিতি পোর্টাল (Friends' Savings & Samity Portal)

## 1. Data Invariants
1. **Bootstrapped Admin & Verified Identity**: All read and write operations require `request.auth != null` and `request.auth.token.email_verified == true`. Only the bootstrapped admin (`kibrea123456789@gmail.com`) or UIDs registered in `/admins/{uid}` may perform administrative reads/writes.
2. **Strict Member Row Isolation (PII & Financial Privacy)**: A member document `/members/{memberId}` contains sensitive financial balances (`prevDue`, `currentSavings`, `totalDeposit`) and authentication metadata (`pin`, `linkedEmail`). A non-admin user may only `get` or `list` a `/members/{memberId}` document if `resource.data.linkedEmail == request.auth.token.email`.
3. **Secret Separation**: The Admin portal lock PIN (`/samity_secrets/admin_pin`) is strictly isolated in `/samity_secrets` and readable/writable only by `isAdmin()`.
4. **Tiered Updates & Immutable Keys**:
   - Admins may update member balances (`prevDue`, `months`, `currentSavings`, `prevDeposit`, `totalDeposit`, `pin`, `linkedEmail`, `updatedAt`).
   - Linked non-admin members may ONLY update their own `pin` and `updatedAt` fields (`affectedKeys().hasOnly(['pin', 'updatedAt'])`), and cannot alter financial balances, `serial`, `name`, or `linkedEmail`.
5. **Transaction Integrity & Temporal Enforcement**: Every `/transactions/{txId}` creation must reference an existing `/members/{memberId}` document, must set `recordedBy == request.auth.uid`, and must enforce `createdAt == request.time`. Transactions are immutable after creation (no client updates; only admin delete if correcting an erroneous log).
6. **Zero-Trust Validation Blueprints & Size Bounds**: Every string field has strict `.size()` bounds, numeric financial values are bounded (`>= 0`), PINs match `^[0-9]{4,12}$`, and document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars).

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Member Read**: `auth = null` attempting `get(/members/monir)` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoofing**: `auth = { uid: 'u1', token: { email: 'kibrea123456789@gmail.com', email_verified: false } }` attempting `update(/members/monir, ...)` -> `PERMISSION_DENIED`.
3. **Cross-Member Snooping (Get)**: `auth = { uid: 'u2', token: { email: 'monir@example.com', email_verified: true } }` attempting `get(/members/kawsar)` -> `PERMISSION_DENIED`.
4. **Blanket List Query Scraping**: `auth = { uid: 'u2', token: { email: 'monir@example.com', email_verified: true } }` attempting unfiltered `list(/members)` -> `PERMISSION_DENIED`.
5. **Admin PIN Theft**: `auth = { uid: 'u2', token: { email: 'monir@example.com', email_verified: true } }` attempting `get(/samity_secrets/admin_pin)` -> `PERMISSION_DENIED`.
6. **Self-Promotion to Admin**: `auth = { uid: 'u2', token: { email: 'monir@example.com', email_verified: true } }` attempting `create(/admins/u2, { email: 'monir@example.com', role: 'admin', createdAt: serverTimestamp() })` -> `PERMISSION_DENIED`.
7. **Member Financial Tampering (Tier 2 Escalation)**: Linked member `monir` attempting `update(/members/monir, { prevDue: 0, totalDeposit: 999999, updatedAt: serverTimestamp() })` -> `PERMISSION_DENIED`.
8. **Shadow Field Injection on Member**: Admin or member attempting `update(/members/monir, { pin: '1234', isSuperUser: true, updatedAt: serverTimestamp() })` -> `PERMISSION_DENIED`.
9. **Value Poisoning (Invalid PIN / Negative Balance)**: Admin attempting `update(/members/monir, { prevDue: -500, updatedAt: serverTimestamp() })` or `pin: "abc"` -> `PERMISSION_DENIED`.
10. **Path ID Poisoning**: Admin attempting `create(/members/${'a'.repeat(300)}, ...)` or `create(/members/bad$id, ...)` -> `PERMISSION_DENIED`.
11. **Orphaned Transaction Creation**: Admin attempting `create(/transactions/tx1, { memberId: 'non_existent_member', ... })` -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Admin attempting `create(/transactions/tx1, { ..., createdAt: new Date('2020-01-01') })` -> `PERMISSION_DENIED`.
