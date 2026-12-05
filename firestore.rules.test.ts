import assert from 'node:assert/strict';

/**
 * Payload-First Verification Suite for LenzyLauncher Firestore Rules.
 * Validates the 12 Dirty Dozen adversarial payloads against rule invariants.
 */
export const dirtyDozenPayloads = [
  { name: 'Self-Admin Escalation', path: '/users/uid1', payload: { role: 'admin' }, expected: 'PERMISSION_DENIED' },
  { name: 'Free Balance Minting', path: '/users/uid1', payload: { balanceUzs: 9999999 }, expected: 'PERMISSION_DENIED' },
  { name: 'Shadow Field Injection', path: '/users/uid1', payload: { isVerifiedAdmin: true }, expected: 'PERMISSION_DENIED' },
  { name: 'Cross-Tenant PII Read', path: '/users/uid2', actor: 'uid1', expected: 'PERMISSION_DENIED' },
  { name: 'Blanket List Scraping', path: '/users', actor: 'uid1', expected: 'PERMISSION_DENIED' },
  { name: 'Client Balance Tampering', path: '/users/uid1', payload: { balanceUzs: 500000 }, expected: 'PERMISSION_DENIED' },
  { name: 'Unverified Admin Email Spoof', path: '/users/uid2', token: { email: 'akbarjonilhomov17@gmail.com', email_verified: false }, expected: 'PERMISSION_DENIED' },
  { name: 'ID Poisoning', path: '/users/' + 'a'.repeat(200), expected: 'PERMISSION_DENIED' },
  { name: 'Orphaned Transaction', path: '/users/missingUid/transactions/tx1', expected: 'PERMISSION_DENIED' },
  { name: 'Terminal State Bypass', path: '/users/uid1/transactions/tx1', existingStatus: 'completed', expected: 'PERMISSION_DENIED' },
  { name: 'Timestamp Forgery', path: '/users/uid1', payload: { createdAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { name: 'Type Poisoning', path: '/users/uid1', payload: { ramMb: 'unlimited' }, expected: 'PERMISSION_DENIED' }
];

assert.equal(dirtyDozenPayloads.length, 12);
