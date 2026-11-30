import test from 'node:test';
import assert from 'node:assert/strict';

/**
 * Validates outgoing Firestore payloads against the exact constraints enforced in
 * firebase-blueprint.json and firestore.rules (Dirty Dozen defensive checks).
 */
function validateLapRecordPayload(
  payload: Record<string, unknown>,
  auth: { uid: string; emailVerified: boolean } | null,
): boolean {
  if (!auth || !auth.emailVerified) return false;
  const required = [
    'id',
    'userId',
    'riderName',
    'riderNumber',
    'trackId',
    'brandId',
    'engineClass',
    'lapTimeMs',
    'weather',
    'createdAt',
  ];
  const keys = Object.keys(payload);
  if (!required.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => required.includes(k))) return false; // blocks shadow/ghost fields

  if (typeof payload.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(payload.id)) return false;
  if (payload.userId !== auth.uid) return false;
  if (typeof payload.riderName !== 'string' || payload.riderName.length < 1 || payload.riderName.length > 48) return false;
  if (typeof payload.riderNumber !== 'string' || !/^[0-9]{1,3}$/.test(payload.riderNumber)) return false;
  if (typeof payload.lapTimeMs !== 'number' || !Number.isInteger(payload.lapTimeMs) || payload.lapTimeMs < 15000 || payload.lapTimeMs > 3600000) return false;
  if (payload.createdAt !== 'SERVER_TIMESTAMP') return false;
  return true;
}

function validateUserProfilePayload(
  payload: Record<string, unknown>,
  docUserId: string,
  auth: { uid: string; emailVerified: boolean } | null,
): boolean {
  if (!auth || !auth.emailVerified || auth.uid !== docUserId) return false;
  const required = ['uid', 'displayName', 'riderNumber', 'careerPoints', 'racesCompleted', 'wins', 'createdAt', 'updatedAt'];
  const allowed = [...required, 'email'];
  const keys = Object.keys(payload);
  if (!required.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => allowed.includes(k))) return false;
  if (payload.uid !== docUserId) return false;
  if (typeof payload.displayName !== 'string' || payload.displayName.length < 1 || payload.displayName.length > 64) return false;
  if (typeof payload.riderNumber !== 'string' || !/^[0-9]{1,3}$/.test(payload.riderNumber)) return false;
  return true;
}

test('Dirty Dozen security payload invariants reject spoofed, unverified, and poisoned writes', () => {
  const validAuth = { uid: 'rider_123', emailVerified: true };
  const baseLap = {
    id: 'lap_1',
    userId: 'rider_123',
    riderName: 'Chase Reid',
    riderNumber: '23',
    trackId: 'redbud',
    brandId: 'ktm',
    engineClass: '450cc_4t',
    lapTimeMs: 74210,
    weather: 'clear',
    createdAt: 'SERVER_TIMESTAMP',
  };

  assert.equal(validateLapRecordPayload(baseLap, validAuth), true);

  // 1. Unauthenticated write
  assert.equal(validateLapRecordPayload(baseLap, null), false);
  // 2. Unverified email bypass
  assert.equal(validateLapRecordPayload(baseLap, { uid: 'rider_123', emailVerified: false }), false);
  // 3. Cross-user spoof
  assert.equal(validateLapRecordPayload({ ...baseLap, userId: 'other_rider' }, validAuth), false);
  // 4. Shadow/ghost field injection
  assert.equal(validateLapRecordPayload({ ...baseLap, isAdmin: true }, validAuth), false);
  // 5. ID poisoning (>128 chars or slashes)
  assert.equal(validateLapRecordPayload({ ...baseLap, id: 'x'.repeat(180) }, validAuth), false);
  assert.equal(validateLapRecordPayload({ ...baseLap, id: 'bad/id' }, validAuth), false);
  // 6. Impossible lap time injection
  assert.equal(validateLapRecordPayload({ ...baseLap, lapTimeMs: 12 }, validAuth), false);
  // 7. Client timestamp spoofing
  assert.equal(validateLapRecordPayload({ ...baseLap, createdAt: '2020-01-01T00:00:00Z' }, validAuth), false);

  // 8. Cross-user profile spoof
  const validProfile = {
    uid: 'rider_123',
    displayName: 'Chase Reid',
    email: 'chase@example.com',
    riderNumber: '23',
    careerPoints: 25,
    racesCompleted: 1,
    wins: 1,
    createdAt: 'SERVER_TIMESTAMP',
    updatedAt: 'SERVER_TIMESTAMP',
  };
  assert.equal(validateUserProfilePayload(validProfile, 'rider_123', validAuth), true);
  assert.equal(validateUserProfilePayload(validProfile, 'rider_999', validAuth), false);
  assert.equal(validateUserProfilePayload({ ...validProfile, role: 'admin' }, 'rider_123', validAuth), false);
});
