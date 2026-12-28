# Nexora Financial — Firestore Security Specification

## 1. Data Invariants
- Every document under `/users/{userId}` and its subcollections (`calculatorHistory`, `savedProducts`, `savedInvestments`, `fcmTokens`, `activityLogs`) belongs exclusively to `userId == request.auth.uid`.
- No user can read, list, create, update, or delete another user's profile, email, calculations, saved products, watchlist, push tokens, or activity logs.
- All single-document target operations validate `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, max length 128).
- All write operations require `request.auth != null && request.auth.token.email_verified == true`.
- Immutable ownership fields (`userId`, `createdAt`) cannot be modified on update.
- Timestamp fields (`createdAt`, `updatedAt`) must match server `request.time`.
- Strict `hasAll` / `hasOnly` on create and `diff().affectedKeys().hasOnly(...)` on update block shadow fields and privilege injection.
- Every string has explicit length bounds; every subcollection `create` verifies parent profile existence.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-user profile read**: User B calls `get('/users/userA')`.
2. **Cross-user list scraping**: User B lists `/users/userA/savedProducts`.
3. **Unverified write**: Signed-in user with `email_verified: false` creates `/users/uid/savedProducts/p1`.
4. **Identity spoofing**: User A writes `userId: 'userB'` inside `/users/userA/savedInvestments/i1`.
5. **Shadow field injection**: User A adds `{ isAdmin: true, role: 'superadmin' }` when creating `/users/userA`.
6. **Ghost update field**: User A updates `/users/userA` with `{ emailVerified: true }`.
7. **Immutable field mutation**: User A updates `/users/userA/savedProducts/p1` changing `userId` or `createdAt`.
8. **Client timestamp forgery**: User A sets `createdAt` to `'2020-01-01T00:00:00Z'` instead of `request.time`.
9. **ID poisoning**: User A creates `/users/userA/savedProducts/` with a 500-char ID or ID containing spaces/slashes.
10. **Value poisoning / oversized string**: User A saves a `name` of 50,000 chars in `savedProducts`.
11. **Invalid enum injection**: User A saves `calculatorType: 'arbitrary-exec'` in `calculatorHistory`.
12. **Blanket collection read**: Any user lists root `/users` collection without owner scope.
13. **Unauthorized news injection**: Non-admin user creates/updates/deletes a document in `/discount_news`.
14. **Admin spoofing with unverified email**: User with `email: 'abha6535@gmail.com'` and `email_verified: false` attempts to write to `/discount_news`.
15. **Self-promoted admin doc**: User attempts to write `/admins/{uid}` to grant themselves admin permissions.
16. **Malicious news URL**: Admin attempts to write `sourceUrl: 'javascript:alert(1)'` to `/discount_news`.
17. **Shadow field in discount_news**: Admin includes `{ sponsored: true }` when writing `/discount_news`.

## 3. Verification
Run `npx eslint firestore.rules` with `@firebase/eslint-plugin-security-rules` and verify all invariants against the finalized rule set before deploying via `DeployRules`.

