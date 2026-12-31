# Security Specification — Bloxd Studio Accounts & Cloud Places

## 1. Data Invariants
1. **Owner-Only Profile Isolation**: Every `/users/{userId}` document contains PII (`email`) and may only be read, created, updated, or deleted by the authenticated user where `request.auth.uid == userId` and `request.auth.token.email_verified == true`. Collection-wide `list` on `/users` is denied.
2. **Required Bloxd Account Link**: Creating a `/users/{userId}` profile requires a valid `bloxdUsername` (`^[a-zA-Z0-9_.-]{3,24}$`) and matching `bloxdProfileUrl` (`https://bloxd.io/player/` prefix).
3. **Master Gate for Places**: Every `/users/{userId}/places/{placeId}` operation requires `request.auth.uid == userId`, `email_verified == true`, and an existing parent `/users/{userId}` profile document (`exists(...)`).
4. **Immutable Ownership & Creation Timestamps**: `uid`, `ownerId`, and `createdAt` cannot be modified after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
5. **Bounded Payload & Schema Strictness**: Every string, number, map, and list has explicit type and size constraints; unknown shadow fields are rejected via `hasOnly()`.

## 2. The "Dirty Dozen" Attack Payloads (Expected: `PERMISSION_DENIED`)
1. **Unauthenticated Profile Read**: `GET /users/alice` with `auth = null`.
2. **Cross-User PII Read**: `GET /users/alice` with `auth.uid = "bob"`, `email_verified = true`.
3. **User Enumeration Query**: `LIST /users` with `auth.uid = "bob"`, `email_verified = true`.
4. **Unverified Email Spoof**: `CREATE /users/alice` with `auth.uid = "alice"`, `email_verified = false`.
5. **Shadow Role Field Injection**: `CREATE /users/alice` including `{ ..., "role": "admin", "isAdmin": true }`.
6. **Malformed Bloxd Username**: `CREATE /users/alice` with `{ "bloxdUsername": "a<script>b" }`.
7. **Mismatched Profile URL**: `CREATE /users/alice` with `{ "bloxdProfileUrl": "https://evil.example/phish" }`.
8. **Orphaned Place Write (No Bloxd Link)**: `CREATE /users/alice/places/p1` before `/users/alice` exists.
9. **Owner ID Spoofing on Place**: `CREATE /users/alice/places/p1` with `{ "ownerId": "mallory" }`.
10. **Client Timestamp Forgery**: `CREATE /users/alice/places/p1` with `{ "createdAt": "2020-01-01T00:00:00Z" }`.
11. **Oversized ID Poisoning**: `CREATE /users/alice/places/<150-char-invalid-id!@#>`
12. **Value Poisoning on Update**: `UPDATE /users/alice/places/p1` setting `{ "name": 99999, "skyPreset": "invalid_sky" }`.
