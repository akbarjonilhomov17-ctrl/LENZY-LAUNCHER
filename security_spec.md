# LenzyLauncher Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. A user document at `/users/{userId}` can only be read by its owner (`request.auth.uid == userId`) or a verified Admin (`akbarjonilhomov17@gmail.com` or `lenzydev@gmail.com` with `email_verified == true`).
2. Self-elevation is impossible: on create, `role` must equal `'user'`, `plan` must equal `'free'`, and `balanceUzs` must equal `0`.
3. Only verified Admins can modify `role`, `balanceUzs`, or `plan` on `/users/{userId}`, or approve/reject `/users/{userId}/transactions/{txId}`.
4. Friends (`/users/{userId}/friends/{friendId}`) and Transactions (`/users/{userId}/transactions/{txId}`) enforce the Master Gate (`exists(/databases/$(database)/documents/users/$(userId))`) and owner UID parity (`ownerId == request.auth.uid`).
5. All document IDs are validated against `^[a-zA-Z0-9_\-]+$` with max length 128.
6. All `createdAt` and `updatedAt` timestamps must match `request.time` and `createdAt` is immutable on updates.
7. Terminal states on transactions (`status == 'completed' || status == 'rejected'`) are locked against client updates.

## 2. The Dirty Dozen Adversarial Payloads
1. **Self-Admin Escalation**: `create /users/uid1` with `{ role: "admin" }`.
2. **Free Balance Minting**: `create /users/uid1` with `{ balanceUzs: 9999999 }`.
3. **Shadow Field Injection**: `create /users/uid1` with extra key `{ isVerifiedAdmin: true }`.
4. **Cross-Tenant PII Read**: `get /users/uid2` authenticated as `uid1`.
5. **Blanket List Scraping**: `list /users` authenticated as `uid1`.
6. **Client Balance Tampering**: `update /users/uid1` changing `balanceUzs` from `0` to `500000`.
7. **Unverified Admin Email Spoof**: `get /users/uid2` with `token.email == 'akbarjonilhomov17@gmail.com'` and `token.email_verified == false`.
8. **ID Poisoning**: `create /users/..%2Fadmin_payload_1500bytes...`
9. **Orphaned Transaction**: `create /users/uid1/transactions/tx1` when parent `/users/uid1` does not exist.
10. **Terminal State Bypass**: `update /users/uid1/transactions/tx1` when existing `status == 'completed'` as non-admin.
11. **Timestamp Forgery**: `create /users/uid1` with `createdAt` set to past client timestamp instead of `request.time`.
12. **Type Poisoning**: `update /users/uid1` with `ramMb: "unlimited"` or `username` exceeding 32 chars.
