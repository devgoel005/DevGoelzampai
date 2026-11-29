# VeriLedger Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity Isolation**: Every user profile (`/users/{userId}`), private PII doc (`/users/{userId}/private/{docId}`), policy document (`/users/{userId}/settings/{settingId}`), and invoice document (`/users/{userId}/invoices/{invoiceId}`) is strictly owned by `request.auth.uid == userId` with verified email (`request.auth.token.email_verified == true`).
2. **PII Isolation**: User email is isolated in `/users/{userId}/private/info` and `list` operations on `/users` and `/users/{userId}/private` are strictly denied.
3. **Master Gate & Orphan Prevention**: Invoices and policy settings under `/users/{userId}/...` cannot be created unless the parent `/users/{userId}` document exists and `incoming().ownerId == request.auth.uid`.
4. **Immutable Fields**: `ownerId`, `id`, `uid`, and `createdAt` cannot be modified after creation.
5. **Temporal Integrity**: `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on both create and update.
6. **Bounded Payloads & No Binary Blobs**: All strings have explicit `.size()` ceilings; all arrays (`blockedVendors`, `lineItems`, `anomalies`, `ruleChecks`, `tamperingSignals`) have strict `.size() <= MAX` limits; binary `pdfUrl` / base64 fields are rejected via `keys().hasOnly(...)`.
7. **Action-Based Updates**: Invoice updates are restricted to explicit actions (`manual_override`, `audit_note`, `policy_reevaluation`) using `affectedKeys().hasOnly(...)` combined with `isValidInvoice(incoming())`.
8. **Secure List Queries**: `allow list` on `/users/{userId}/invoices` enforces `existing().ownerId == request.auth.uid` without `get()` or `exists()` lookups.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Invoice Read**: `GET /users/userA/invoices/inv-1` with `auth = null`.
2. **Cross-Tenant Invoice Read**: `GET /users/userA/invoices/inv-1` authenticated as `userB`.
3. **Unverified Email Write**: `CREATE /users/userA` with `auth = { uid: 'userA', token: { email_verified: false } }`.
4. **Identity Spoofing on Create**: `CREATE /users/userA/invoices/inv-1` with `ownerId: 'userB'` while signed in as `userA`.
5. **Ghost / Shadow Field Injection**: `CREATE /users/userA/invoices/inv-1` containing extra field `isAdminApproved: true` or `pdfUrl: 'data:...'`.
6. **Orphaned Subcollection Write**: `CREATE /users/userA/invoices/inv-1` before `/users/userA` exists.
7. **ID Poisoning**: `CREATE /users/userA/invoices/bad..id$1500chars` failing `isValidId(invoiceId)`.
8. **Client Timestamp Forgery**: `CREATE /users/userA/invoices/inv-1` with `createdAt: '2020-01-01T00:00:00Z'` instead of server `request.time`.
9. **Immutable Field Mutation**: `UPDATE /users/userA/invoices/inv-1` attempting to mutate `totalAmount` or `ownerId`.
10. **Value Poisoning on Allowed Update Key**: `UPDATE /users/userA/invoices/inv-1` changing `manualOverride` to `'HACKED'` or `auditNote` to a 5000-character string.
11. **Unbounded Array / Resource Exhaustion**: `CREATE /users/userA/settings/policy` with `blockedVendors` array of 100 items (`> 50`).
12. **Blanket User List Scraping**: `LIST /users` or `LIST /users/userA/private` authenticated as any signed-in user.
