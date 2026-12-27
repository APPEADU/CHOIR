# AESDAC CHOIR Security Specification

## 1. Data Invariants
1. **Default Deny**: All unrecognized Firestore paths deny read and write access.
2. **RBAC Ground Truth**: Roles are resolved strictly from `/users/{uid}` in Firestore or the verified bootstrapped admin email (`appeadusolomon65@gmail.com` with `email_verified == true`), never from client-supplied claims.
3. **Privilege Escalation Prevention**: Users cannot modify their own `role`, `status`, or `membershipId` in `/users/{uid}`.
4. **PII Isolation**: Full member records containing addresses, phone numbers, next-of-kin, and emergency contacts reside strictly in `/members/{memberId}` and are readable only by authorized staff or the matching `authUid`. Non-PII gallery projections live separately in `/memberDirectory/{memberId}`.
5. **Financial Integrity**: General members can only submit `Pending Verification` records to `/payments/{id}` matching their own `authUid`. Only the Treasurer or System Administrator can verify, approve, reject, issue receipts, or modify `/income`, `/expenses`, and `/dues`.
6. **Attendance Integrity**: Members cannot create, modify, or delete `/attendance` records; they may only read their own records and submit correction requests to `/attendanceRequests`.
7. **Confidentiality**: `/disciplinaryCases` is strictly limited to `System Administrator`, `Disciplinary Committee Member`, `Elder in Charge`, and `Choir Leader`. `/welfare` is restricted to authorized leadership.
8. **Immutable Audit Trail**: `/auditLogs` records cannot be updated or deleted once written.

## 2. Adversarial Test Matrix ("Dirty Dozen" Scenarios)
1. Unauthenticated write to `/systemSettings/branding` -> DENIED.
2. General member self-escalating `/users/{uid}.role` to `System Administrator` -> DENIED.
3. Unverified email spoofing `appeadusolomon65@gmail.com` with `email_verified: false` -> DENIED.
4. General member reading another member's `/members/{otherId}` PII record -> DENIED.
5. General member listing `/disciplinaryCases` -> DENIED.
6. General member creating `/payments/{id}` with `status: "Approved"` directly -> DENIED.
7. General member updating `/attendance/{id}` status to `"PRESENT"` -> DENIED.
8. General member creating `/receipts/{id}` or `/income/{id}` -> DENIED.
9. Updating or deleting an existing `/auditLogs/{id}` entry -> DENIED.
10. Document ID poisoning (`id.size() > 128` or containing invalid characters) -> DENIED.
11. Reading another member's targeted `/payments` or `/receipts` via unbounded list query -> DENIED.
12. Deleting `/systemSettings/branding` by a non-admin -> DENIED.
