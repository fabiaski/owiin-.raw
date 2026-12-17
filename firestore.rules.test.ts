/**
 * Security TDD Spec Runner for owiin.raw Firestore Rules.
 * Verifies the "Dirty Dozen" adversarial payloads against DRAFT_firestore.rules / firestore.rules.
 * Designed for execution with @firebase/rules-unit-testing when Firestore Emulator is available.
 */
import { readFileSync } from 'node:fs';

export const DIRTY_DOZEN_CASES = [
  {
    name: '1. Unverified Admin Spoof',
    auth: { uid: 'spoof-uid', token: { email: 'fabiaski13@gmail.com', email_verified: false } },
    path: 'events/evt_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Shadow Field Injection on Client',
    auth: { uid: 'admin-uid', token: { email: 'fabiaski13@gmail.com', email_verified: true } },
    path: 'clients/cli_1',
    operation: 'create',
    payload: { fullName: 'Ana', email: 'ana@example.com', phone: '555', notes: '', createdByUid: 'admin-uid', isVip: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Self-Assigned Admin Escalation',
    auth: { uid: 'attacker-uid', token: { email: 'attacker@example.com', email_verified: true } },
    path: 'admins/attacker-uid',
    operation: 'create',
    payload: { uid: 'attacker-uid', name: 'Attacker', email: 'attacker@example.com', role: 'owner' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. PII Blanket Read / List on Clients',
    auth: { uid: 'client-uid', token: { email: 'client@example.com', email_verified: true } },
    path: 'clients',
    operation: 'list_unscoped',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Cross-Tenant Gallery Read',
    auth: { uid: 'client-b', token: { email: 'b@example.com', email_verified: true } },
    path: 'galleries/gal_client_a',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Orphaned Photo Creation (Missing Gallery)',
    auth: { uid: 'admin-uid', token: { email: 'fabiaski13@gmail.com', email_verified: true } },
    path: 'photos/ph_orphan',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Selection on Gallery with allowSelection = false',
    auth: { uid: 'client-a', token: { email: 'a@example.com', email_verified: true } },
    path: 'selections/sel_locked',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Terminal Selection Mutation (status == approved)',
    auth: { uid: 'client-a', token: { email: 'a@example.com', email_verified: true } },
    path: 'selections/sel_approved',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Role Spoof in Comment Reply',
    auth: { uid: 'client-a', token: { email: 'a@example.com', email_verified: true } },
    path: 'commentReplies/rep_spoof',
    operation: 'create',
    payload: { authorRole: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. ID Poisoning (>128 chars or invalid chars)',
    auth: { uid: 'admin-uid', token: { email: 'fabiaski13@gmail.com', email_verified: true } },
    path: `events/${'x'.repeat(200)}`,
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Timestamp Forgery on Comment',
    auth: { uid: 'client-a', token: { email: 'a@example.com', email_verified: true } },
    path: 'comments/com_backdated',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Client Overwriting FinalDelivery archiveUrl',
    auth: { uid: 'client-a', token: { email: 'a@example.com', email_verified: true } },
    path: 'finalDeliveries/del_1',
    operation: 'update',
    payload: { archiveUrl: 'https://evil.example.com/payload.zip' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '13. Unauthenticated Guest Gallery List Enumeration',
    auth: null,
    path: 'guestGalleries',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '14. Guest Selection on Locked or Unpublished Gallery',
    auth: null,
    path: 'guestGalleries/0123456789abcdef01234567/selections/ph_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '15. Guest Comment Admin Role Spoof',
    auth: null,
    path: 'guestGalleries/0123456789abcdef01234567/comments/com_spoof',
    operation: 'create',
    payload: { authorRole: 'admin', isResolved: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '16. Self-Created Photographer Session Escalation',
    auth: { uid: 'rogue-uid', token: { email: 'rogue@example.com', email_verified: true } },
    path: 'photographerSessions/rogue-uid',
    operation: 'create',
    payload: { uid: 'rogue-uid', photographerId: 'ph_nonexistent', email: 'rogue@example.com', fullName: 'Rogue', isActive: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '17. Suspended Photographer Gallery Mutation',
    auth: { uid: 'photo-suspended', token: { email: 'suspended@example.com', email_verified: true } },
    path: 'galleries/gal_assigned_suspended',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '18. Cross-Photographer Event Read',
    auth: { uid: 'photo-a', token: { email: 'a@studio.com', email_verified: true } },
    path: 'events/evt_assigned_b',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
];

export function loadRulesText(): string {
  return readFileSync('firestore.rules', 'utf8');
}
