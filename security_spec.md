# Security Specification — owiin.raw Firebase Architecture

## 1. Data Invariants
1. **Unique Sole Admin Identity**: ONLY the single owner (`fabiaski13@gmail.com` with `email_verified == true`) is admin (`isAdmin()`). No other user can become an admin or create accounts; only the unique admin can create photographer or client accounts, events, galleries, photos, eventStatuses, or finalDeliveries.
2. **PII Isolation**: `/clients/{clientId}` holds `email` and `phone`. Reads and list queries are strictly restricted to `isAdmin()` or the client whose verified email matches `resource.data.email`.
3. **Client Ownership Enforcement**: Every `event`, `gallery`, `photo`, `selection`, `comment`, `commentReply`, and `finalDelivery` carries `clientEmail`. List queries and gets for non-admins MUST enforce `resource.data.clientEmail == request.auth.token.email && request.auth.token.email_verified == true`.
4. **Relational Integrity**:
   - `galleries` must reference an existing `events/{eventId}`.
   - `photos` must reference an existing `galleries/{galleryId}` and `events/{eventId}`.
   - `selections` must reference an existing `galleries/{galleryId}` and `photos/{photoId}` where `gallery.clientEmail == request.auth.token.email` and `gallery.allowSelection == true`.
   - `comments` must reference an existing `galleries/{galleryId}` owned by `clientEmail`.
   - `commentReplies` must reference an existing `comments/{commentId}` and enforce `authorRole == (isAdmin() ? 'admin' : 'client')`.
5. **Terminal State Locking**: Once a `selection.status == 'approved'`, non-admin users cannot update or delete it.
6. **Temporal Integrity**: `createdAt` (or `deliveredAt`) on creation must equal `request.time`; `createdAt` is immutable on updates; `updatedAt` on updates must equal `request.time`.
7. **Strict Keys & Bounds**: Every entity enforces `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on non-admin updates, `isValidId()` on single-doc paths, and `.size()` limits on all strings.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Admin Spoof**: Sign-in with `email: 'fabiaski13@gmail.com'` and `email_verified: false` attempting to create `/events/evt_1` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on Client**: Admin or client sending `{ ..., isVip: true }` on `/clients/cli_1` -> `PERMISSION_DENIED` (blocked by `hasOnly`).
3. **Self-Assigned Admin Escalation**: Regular user creating `/admins/{theirUid}` with `{ role: 'owner' }` -> `PERMISSION_DENIED`.
4. **PII Blanket Read / Scraping**: Non-admin authenticated user executing `list` on `/clients` without matching their own email -> `PERMISSION_DENIED`.
5. **Cross-Tenant Gallery Read**: Client B reading `/galleries/gal_A` belonging to Client A -> `PERMISSION_DENIED`.
6. **Orphaned Photo Creation**: Admin creating `/photos/ph_1` with non-existent `galleryId` -> `PERMISSION_DENIED` (`exists()` check).
7. **Selection on Locked Gallery**: Client creating `/selections/sel_1` on a gallery with `allowSelection: false` -> `PERMISSION_DENIED`.
8. **Terminal Selection Mutation**: Client updating `/selections/sel_1` when `existing().status == 'approved'` -> `PERMISSION_DENIED`.
9. **Role Spoof in Comment Reply**: Client creating `/commentReplies/rep_1` with `authorRole: 'admin'` -> `PERMISSION_DENIED`.
10. **ID Poisoning**: Requesting `get /events/<1500-char-invalid-id>` -> `PERMISSION_DENIED` (`isValidId` check).
11. **Timestamp Forgery**: Client creating `/comments/com_1` with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
12. **Arbitrary FinalDelivery Overwrite by Client**: Client trying to modify `archiveUrl` or `totalPhotos` instead of only incrementing `downloadCount` -> `PERMISSION_DENIED`.

## 3. Passwordless Guest Capability Invariants (`/guestPinIndex` & `/guestGalleries`)
1. **Zero PII Exposure**: Neither `/guestPinIndex` nor `/guestGalleries` nor any subcollection contains `clientEmail`, `phone`, `adminUid`, or plaintext `accessCode`.
2. **No Enumeration**: `allow list` on `/guestPinIndex` and `/guestGalleries` is strictly `false` (only single-document `get` via 64-hex SHA-256 PIN lookup ID or 16–64 char unguessable `accessToken`).
3. **Revocable Publishing & Download Gate**: All guest `get`, `list`, `create`, `update`, and `delete` operations require the parent `/guestGalleries/{accessToken}` to exist with `isPublished == true`. Furthermore, when `allowDownload == false`, `urlOriginal` is stored as empty string `""` in `/guestGalleries/{accessToken}/photos`.
4. **Locked Selections & Role Integrity**: Guests cannot modify `status == 'approved'` selections, cannot update `allowSelection == false` galleries, and cannot forge `authorRole == 'admin'` or `isResolved == true` on `/guestGalleries/{accessToken}/comments`.
5. **Adversarial Cases 13–15**:
   - **13. Guest Gallery Enumeration**: Unauthenticated `list` on `/guestGalleries` or `/guestPinIndex` -> `PERMISSION_DENIED`.
   - **14. Guest Selection on Locked Gallery**: Unauthenticated `create` in `/guestGalleries/{token}/selections/{photoId}` when parent `allowSelection == false` -> `PERMISSION_DENIED`.
   - **15. Guest Comment Admin Spoof**: Unauthenticated `create` in `/guestGalleries/{token}/comments/{id}` with `authorRole: 'admin'` -> `PERMISSION_DENIED`.

## 4. Photographer RBAC & Studio Hierarchy (`/photographers`, `/photographerInvites`, `/photographerSessions`)
1. **Admin-Only Photographer Creation**: Only `isAdmin()` can create, suspend (`isActive: false`), or delete `/photographers/{photographerId}`, `/photographerInvites/{emailHash}`, and `/photographerSessions/{uid}`, and only `isAdmin()` can assign `photographerId` / `photographerEmail` on `events`.
2. **Self-Claim Bound to Verified Invite**: A user signing in with Google can claim `/photographerSessions/{uid}` ONLY when `exists(/photographers/{photographerId})`, `photographer.email == request.auth.token.email`, `photographer.isActive == true`, and `request.auth.token.email_verified == true`.
3. **Scoped Event & Gallery Isolation**: Active photographers (`isActivePhotographer()`) can read/upload/edit ONLY events, galleries, photos, selections, comments, and final deliveries where `photographerEmail == request.auth.token.email` (or parent gallery's `photographerEmail` matches). They cannot view or mutate other photographers' events or `/clients` PII records.
4. **Staff-Only Bypass vs Mandatory Client PIN**: Only `isAdmin()` or an assigned active photographer can view an unpublished or un-PINned preview directly; clients and unauthenticated guests always authenticate gallery access via mandatory PIN verification.
5. **Public Portfolio & Persistent Blobs**: Active photographers and admins can curate `/portfolioItems` and store watermarked WebP variants in `/photoBlobs/{photoId}` (no enumeration via `allow list: if false`).
6. **Adversarial Cases 16–18**:
   - **16. Self-Registered Photographer Spoof**: Non-admin user creating `/photographers/phg_evil` or `/photographerSessions/{theirUid}` without an active admin-created record -> `PERMISSION_DENIED`.
   - **17. Cross-Photographer Event Read**: Active Photographer A listing or reading Photographer B's `/events` or `/galleries` -> `PERMISSION_DENIED`.
   - **18. Suspended Photographer Lockout**: Photographer with `isActive: false` attempting to create `/photos/{id}` or update `/galleries/{id}` -> `PERMISSION_DENIED`.

