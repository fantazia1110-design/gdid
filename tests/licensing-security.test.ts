import { describe, it, expect } from 'vitest';
import {
  hashPassword,
  verifyPassword,
  encryptAesGcm,
  decryptAesGcm,
  randomToken,
  generateEd25519KeyPair,
  issueSignedLicense,
  verifySignedLicense,
  hasPermission,
  type SignedLicensePayload,
} from '@bravo/core';

describe('Cryptography & Security Primitives', () => {
  it('hashes and verifies passwords with unique random salt via scrypt', () => {
    const h1 = hashPassword('Bravo@2027!');
    const h2 = hashPassword('Bravo@2027!');
    expect(h1).not.toBe(h2);
    expect(verifyPassword('Bravo@2027!', h1)).toBe(true);
    expect(verifyPassword('WrongPass!', h1)).toBe(false);
  });

  it('encrypts & decrypts with AES-256-GCM and rejects tampered ciphertext', () => {
    const key = randomToken(32);
    const blob = encryptAesGcm('{"secret":"formula-v1"}', key);
    expect(decryptAesGcm(blob, key).toString('utf8')).toBe('{"secret":"formula-v1"}');
    const tampered = { ...blob, ciphertext: blob.ciphertext.slice(0, -4) + 'AAAA' };
    expect(() => decryptAesGcm(tampered, key)).toThrow();
  });
});

describe('Ed25519 Signed Licenses & 15-Day Offline Grace Window', () => {
  const keys = generateEd25519KeyPair();

  const basePayload = (overrides: Partial<SignedLicensePayload> = {}): SignedLicensePayload => ({
    licenseKey: 'BRV-2027-TEST-0001',
    tenantId: 'ten-1',
    tenantSlug: 'test-factory',
    companyName: 'Test Factory',
    planCode: 'enterprise_annual',
    saleType: 'annual',
    seatLimit: 10,
    offlineGraceDays: 15,
    issuedAt: '2026-12-01T00:00:00.000Z',
    lastOnlineVerifiedAt: '2026-12-05T00:00:00.000Z',
    expiresAt: '2027-12-01T00:00:00.000Z',
    cloudUpdatesUntil: '2027-12-01T00:00:00.000Z',
    includesCloudSync: true,
    maxVersionAllowed: null,
    ...overrides,
  });

  it('verifies valid signature and warns near end of 15-day offline grace window', () => {
    const signed = issueSignedLicense(basePayload(), keys.privateKeyPem);
    const day12 = verifySignedLicense(signed, {
      publicKeyPem: keys.publicKeyPem,
      nowMs: Date.parse('2026-12-17T00:00:00.000Z'),
      isOnline: false,
    });
    expect(day12.valid).toBe(true);
    expect(day12.daysUntilGraceExpiry).toBe(3);
    expect(day12.status).toBe('valid_grace_warning');
    expect(day12.dataPreserved).toBe(true);
  });

  it('locks read-only after 15-day offline grace WITHOUT deleting data', () => {
    const signed = issueSignedLicense(basePayload(), keys.privateKeyPem);
    const day17 = verifySignedLicense(signed, {
      publicKeyPem: keys.publicKeyPem,
      nowMs: Date.parse('2026-12-22T00:00:00.000Z'),
      isOnline: false,
    });
    expect(day17.valid).toBe(false);
    expect(day17.status).toBe('expired_offline_grace');
    expect(day17.accessMode).toBe('read_only_locked');
    expect(day17.dataPreserved).toBe(true);
  });

  it('rejects tampered payloads immediately', () => {
    const signed = issueSignedLicense(basePayload(), keys.privateKeyPem);
    signed.payload.seatLimit = 999;
    const res = verifySignedLicense(signed, { publicKeyPem: keys.publicKeyPem });
    expect(res.valid).toBe(false);
    expect(res.status).toBe('invalid_signature');
    expect(res.dataPreserved).toBe(true);
  });

  it('detects device clock rollback tampering', () => {
    const signed = issueSignedLicense(basePayload(), keys.privateKeyPem);
    const res = verifySignedLicense(signed, {
      publicKeyPem: keys.publicKeyPem,
      nowMs: Date.parse('2026-12-04T00:00:00.000Z'),
      lastSeenMonotonicMs: Date.parse('2026-12-10T12:00:00.000Z'),
      isOnline: false,
    });
    expect(res.valid).toBe(false);
    expect(res.status).toBe('clock_tamper_detected');
    expect(res.dataPreserved).toBe(true);
  });

  it('never expires Lifetime (Perpetual) license usage even when cloud updates end', () => {
    const signed = issueSignedLicense(
      basePayload({
        saleType: 'lifetime',
        expiresAt: null,
        cloudUpdatesUntil: '2026-06-01T00:00:00.000Z',
        includesCloudSync: false,
        lastOnlineVerifiedAt: '2026-01-01T00:00:00.000Z',
      }),
      keys.privateKeyPem
    );
    const farFuture = verifySignedLicense(signed, {
      publicKeyPem: keys.publicKeyPem,
      nowMs: Date.parse('2035-06-01T00:00:00.000Z'),
      isOnline: false,
    });
    expect(farFuture.valid).toBe(true);
    expect(farFuture.cloudUpdatesEntitled).toBe(false);
    expect(farFuture.dataPreserved).toBe(true);
  });
});

describe('RBAC Permission Matrix', () => {
  it('enforces granular role permissions across modules', () => {
    expect(hasPermission('super_admin', 'control_plane', 'settings')).toBe(true);
    expect(hasPermission('company_admin', 'inventory', 'delete')).toBe(true);
    expect(hasPermission('cashier', 'pos', 'create')).toBe(true);
    expect(hasPermission('cashier', 'accounting', 'cancel')).toBe(false);
    expect(hasPermission('accountant', 'accounting', 'cancel')).toBe(true);
    expect(hasPermission('accountant', 'accounting', 'approve')).toBe(true);
    expect(hasPermission('employee', 'inventory', 'view')).toBe(true);
    expect(hasPermission('employee', 'inventory', 'delete')).toBe(false);
  });
});
