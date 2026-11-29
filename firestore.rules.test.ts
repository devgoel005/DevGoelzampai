/**
 * Dirty Dozen Security Specification Verification Suite for VeriLedger Firestore Rules.
 * Covers all 12 adversarial payloads against /users, /users/{userId}/private,
 * /users/{userId}/settings, and /users/{userId}/invoices.
 */
import assert from 'node:assert/strict';

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated invoice read',
    operation: 'get',
    path: '/users/userA/invoices/inv-seed-1',
    auth: null,
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-tenant invoice read',
    operation: 'get',
    path: '/users/userA/invoices/inv-seed-1',
    auth: { uid: 'userB', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email user profile write',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email_verified: false },
    payload: { uid: 'userA', displayName: 'Spoofed User' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity spoofing on invoice creation',
    operation: 'create',
    path: '/users/userA/invoices/inv-1',
    auth: { uid: 'userA', email_verified: true },
    payload: { id: 'inv-1', ownerId: 'userB' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow / ghost field injection (pdfUrl or isAdmin)',
    operation: 'create',
    path: '/users/userA/invoices/inv-1',
    auth: { uid: 'userA', email_verified: true },
    payload: { id: 'inv-1', ownerId: 'userA', pdfUrl: 'data:application/pdf;base64,...', isAdminApproved: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Orphaned subcollection write without parent /users/{uid}',
    operation: 'create',
    path: '/users/orphanUser/settings/policy',
    auth: { uid: 'orphanUser', email_verified: true },
    payload: { ownerId: 'orphanUser', autoApproveLimit: 100000 },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'ID poisoning in path variable',
    operation: 'create',
    path: `/users/userA/invoices/${'x'.repeat(200)}`,
    auth: { uid: 'userA', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client timestamp forgery on create',
    operation: 'create',
    path: '/users/userA/invoices/inv-1',
    auth: { uid: 'userA', email_verified: true },
    payload: { id: 'inv-1', ownerId: 'userA', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immutable financial field mutation on update',
    operation: 'update',
    path: '/users/userA/invoices/inv-seed-1',
    auth: { uid: 'userA', email_verified: true },
    payload: { totalAmount: 1, ownerId: 'userA' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Value poisoning on allowed update key (invalid enum / oversized note)',
    operation: 'update',
    path: '/users/userA/invoices/inv-seed-1',
    auth: { uid: 'userA', email_verified: true },
    payload: { manualOverride: 'FORCE_BYPASS', auditNote: 'a'.repeat(5000) },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unbounded array exhaustion on policy blockedVendors',
    operation: 'create',
    path: '/users/userA/settings/policy',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userA', blockedVendors: Array.from({ length: 100 }, (_, i) => `V-${i}`) },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Blanket list query scraping on /users and /private',
    operation: 'list',
    path: '/users',
    auth: { uid: 'userA', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
];

assert.equal(DIRTY_DOZEN_CASES.length, 12);
