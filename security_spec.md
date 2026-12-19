# SocialPulse Security Specification (Firestore Rules)

## 1. Data Invariants
1. **Strict Ownership**: A user may only read, create, update, or delete their own `/users/{userId}` document and `/users/{userId}/analyses/{analysisId}` subcollection documents.
2. **PII Isolation**: User profile documents contain `email`, `displayName`, and `photoURL`. Blanket `isSignedIn()` reads are forbidden; access is restricted strictly to `isOwner(userId)`.
3. **Master Gate**: Every write under `/users/{userId}/analyses/{analysisId}` verifies the parent `/users/{userId}` document exists and belongs to `request.auth.uid`.
4. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, and `createdAt` cannot change after creation. `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
5. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
6. **Bounded Payloads**: Every string, URL, number, and array (`keyTakeaways <= 20`, `instagramCarousel <= 20`, `hashtags <= 50`) enforces strict type and size bounds to prevent shadow fields and resource exhaustion.
7. **Secure List Queries**: `allow list` on `/users/{userId}/analyses` explicitly checks `isOwner(userId) && resource.data.ownerId == request.auth.uid` (no delegation to client filters).

## 2. Dirty Dozen Malicious Payloads (All Expected: PERMISSION_DENIED)
1. **Unauthenticated read**: `GET /users/uid_a/analyses/doc_1` with `auth: null`.
2. **Cross-user profile snooping**: `GET /users/uid_b` as `uid_a`.
3. **Cross-user analysis listing**: `LIST /users/uid_b/analyses` as `uid_a`.
4. **Identity spoofing on create**: `CREATE /users/uid_a/analyses/doc_1` with `ownerId: "uid_b"`.
5. **Shadow field injection on profile**: `CREATE /users/uid_a` adding `isAdmin: true`.
6. **Shadow field injection on analysis**: `UPDATE /users/uid_a/analyses/doc_1` adding `published: true`.
7. **Unverified email write**: `CREATE /users/uid_a` with `email_verified: false`.
8. **Malformed / poisoned document ID**: `CREATE /users/uid_a/analyses/bad id$1234` (violates `^[a-zA-Z0-9_-]+$`).
9. **Timestamp forgery**: `CREATE /users/uid_a/analyses/doc_1` with `createdAt` set to a past client timestamp instead of `request.time`.
10. **Immutable owner tampering**: `UPDATE /users/uid_a/analyses/doc_1` changing `ownerId` from `"uid_a"` to `"uid_b"`.
11. **Oversized URL / title poisoning**: `CREATE /users/uid_a/analyses/doc_1` with `title` length > 240 or `url` starting with `javascript:`.
12. **Unbounded array / invalid element type**: `CREATE /users/uid_a/analyses/doc_1` with `hashtags` size > 50 or `hashtags[0]: 123`.
