import { canonicalJson, signEd25519, verifyEd25519 } from './crypto';

export type SaleType = 'monthly' | 'annual' | 'lifetime';

export const OFFLINE_GRACE_DAYS = 15;
const CLOCK_ROLLBACK_TOLERANCE_MS = 5 * 60 * 1000; // 5 minutes for NTP drift

export interface SignedLicensePayload {
  licenseKey: string;
  tenantId: string;
  tenantSlug: string;
  companyName: string;
  planCode: string;
  saleType: SaleType;
  seatLimit: number;
  offlineGraceDays: number;
  issuedAt: string;
  lastOnlineVerifiedAt: string;
  /** Null for lifetime perpetual usage right */
  expiresAt: string | null;
  /** Separate entitlement for cloud sync, updates, and technical support */
  cloudUpdatesUntil: string | null;
  includesCloudSync: boolean;
  maxVersionAllowed: string | null;
  deviceFingerprint?: string | null;
}

export interface SignedLicenseToken {
  payload: SignedLicensePayload;
  signatureB64: string;
}

export type LicenseStatusCode =
  | 'valid'
  | 'valid_grace_warning'
  | 'valid_lifetime_cloud_expired'
  | 'expired_offline_grace'
  | 'expired_subscription'
  | 'clock_tamper_detected'
  | 'invalid_signature'
  | 'device_mismatch'
  | 'revoked';

export interface LicenseVerificationResult {
  valid: boolean;
  /** Even when invalid/expired, customer data is NEVER deleted; app shifts to read-only lock */
  accessMode: 'full' | 'core_offline_only' | 'read_only_locked';
  status: LicenseStatusCode;
  daysUntilGraceExpiry: number;
  daysUntilSubscriptionExpiry: number | null;
  cloudUpdatesEntitled: boolean;
  warnings: string[];
  /** Guaranteed true — enforces Section 6 non-destructive rule */
  dataPreserved: true;
}

export function issueSignedLicense(
  payload: SignedLicensePayload,
  privateKeyPem: string
): SignedLicenseToken {
  const normalized: SignedLicensePayload = {
    ...payload,
    offlineGraceDays: payload.offlineGraceDays > 0 ? payload.offlineGraceDays : OFFLINE_GRACE_DAYS,
    expiresAt: payload.saleType === 'lifetime' ? null : payload.expiresAt,
  };
  const signatureB64 = signEd25519(canonicalJson(normalized), privateKeyPem);
  return { payload: normalized, signatureB64 };
}

export interface VerifyLicenseOptions {
  publicKeyPem: string;
  nowMs?: number;
  /** Stored monotonic UTC timestamp from local SQLite offline_meta to detect clock rollback tampering */
  lastSeenMonotonicMs?: number | null;
  deviceFingerprint?: string | null;
  isOnline?: boolean;
  isRevoked?: boolean;
}

export function verifySignedLicense(
  token: SignedLicenseToken,
  options: VerifyLicenseOptions
): LicenseVerificationResult {
  const nowMs = options.nowMs ?? Date.now();
  const warnings: string[] = [];

  if (options.isRevoked) {
    return {
      valid: false,
      accessMode: 'read_only_locked',
      status: 'revoked',
      daysUntilGraceExpiry: 0,
      daysUntilSubscriptionExpiry: 0,
      cloudUpdatesEntitled: false,
      warnings: ['License has been revoked by platform administration. Customer data remains preserved.'],
      dataPreserved: true,
    };
  }

  // 1. Verify Ed25519 cryptographic signature (blocks any local modification of grace days, seats, expiry, saleType)
  const sigValid = verifyEd25519(canonicalJson(token.payload), token.signatureB64, options.publicKeyPem);
  if (!sigValid) {
    return {
      valid: false,
      accessMode: 'read_only_locked',
      status: 'invalid_signature',
      daysUntilGraceExpiry: 0,
      daysUntilSubscriptionExpiry: null,
      cloudUpdatesEntitled: false,
      warnings: ['Digital signature verification failed. License payload may have been modified locally.'],
      dataPreserved: true,
    };
  }

  // 2. Enforce optional device binding
  if (
    token.payload.deviceFingerprint &&
    options.deviceFingerprint &&
    token.payload.deviceFingerprint !== options.deviceFingerprint
  ) {
    return {
      valid: false,
      accessMode: 'read_only_locked',
      status: 'device_mismatch',
      daysUntilGraceExpiry: 0,
      daysUntilSubscriptionExpiry: null,
      cloudUpdatesEntitled: false,
      warnings: ['This signed license is bound to a different device fingerprint.'],
      dataPreserved: true,
    };
  }

  // 3. Monotonic clock tamper detection (blocks rolling system clock backward to stretch 15-day grace)
  if (
    options.lastSeenMonotonicMs !== null &&
    options.lastSeenMonotonicMs !== undefined &&
    nowMs < options.lastSeenMonotonicMs - CLOCK_ROLLBACK_TOLERANCE_MS
  ) {
    return {
      valid: false,
      accessMode: 'read_only_locked',
      status: 'clock_tamper_detected',
      daysUntilGraceExpiry: 0,
      daysUntilSubscriptionExpiry: null,
      cloudUpdatesEntitled: false,
      warnings: ['System clock rollback detected. Connect online to re-verify license time.'],
      dataPreserved: true,
    };
  }

  const msPerDay = 24 * 60 * 60 * 1000;
  const lastVerifiedMs = Date.parse(token.payload.lastOnlineVerifiedAt);
  const graceDays = token.payload.offlineGraceDays;
  const graceDeadlineMs = lastVerifiedMs + graceDays * msPerDay;
  const daysUntilGraceExpiry = Math.ceil((graceDeadlineMs - nowMs) / msPerDay);

  const cloudUpdatesEntitled = token.payload.cloudUpdatesUntil
    ? Date.parse(token.payload.cloudUpdatesUntil) >= nowMs
    : token.payload.saleType !== 'lifetime';

  // 4. Separate LIFETIME perpetual license from MONTHLY / ANNUAL subscriptions
  if (token.payload.saleType === 'lifetime') {
    // Lifetime software usage NEVER expires due to unrenewed monthly subscription!
    // Only cloud sync / feature updates check cloudUpdatesUntil.
    if (!options.isOnline && nowMs > graceDeadlineMs && token.payload.includesCloudSync && cloudUpdatesEntitled) {
      warnings.push(
        `Cloud sync offline grace period (${graceDays} days) exceeded. Core perpetual ERP remains usable; reconnect to resume cloud sync.`
      );
      return {
        valid: true,
        accessMode: 'core_offline_only',
        status: 'valid_lifetime_cloud_expired',
        daysUntilGraceExpiry: 0,
        daysUntilSubscriptionExpiry: null,
        cloudUpdatesEntitled: false,
        warnings,
        dataPreserved: true,
      };
    }

    if (!cloudUpdatesEntitled) {
      warnings.push(
        'Perpetual usage license is active. Cloud services & feature update maintenance period has ended (security updates remain eligible).'
      );
      return {
        valid: true,
        accessMode: 'core_offline_only',
        status: 'valid_lifetime_cloud_expired',
        daysUntilGraceExpiry: Math.max(0, daysUntilGraceExpiry),
        daysUntilSubscriptionExpiry: null,
        cloudUpdatesEntitled: false,
        warnings,
        dataPreserved: true,
      };
    }

    return {
      valid: true,
      accessMode: 'full',
      status: 'valid',
      daysUntilGraceExpiry: Math.max(0, daysUntilGraceExpiry),
      daysUntilSubscriptionExpiry: null,
      cloudUpdatesEntitled: true,
      warnings,
      dataPreserved: true,
    };
  }

  // 5. Subscription expiry check (monthly / annual)
  let daysUntilSubscriptionExpiry: number | null = null;
  if (token.payload.expiresAt) {
    const expiresMs = Date.parse(token.payload.expiresAt);
    daysUntilSubscriptionExpiry = Math.ceil((expiresMs - nowMs) / msPerDay);
    if (nowMs > expiresMs) {
      return {
        valid: false,
        accessMode: 'read_only_locked',
        status: 'expired_subscription',
        daysUntilGraceExpiry: 0,
        daysUntilSubscriptionExpiry: 0,
        cloudUpdatesEntitled: false,
        warnings: ['Subscription has expired. Renew to restore write operations. Customer data is safely preserved.'],
        dataPreserved: true,
      };
    }
    if (daysUntilSubscriptionExpiry <= 7) {
      warnings.push(`Subscription expires in ${daysUntilSubscriptionExpiry} day(s).`);
    }
  }

  // 6. 15-day offline grace window check for subscriptions when offline
  if (!options.isOnline && nowMs > graceDeadlineMs) {
    return {
      valid: false,
      accessMode: 'read_only_locked',
      status: 'expired_offline_grace',
      daysUntilGraceExpiry: 0,
      daysUntilSubscriptionExpiry,
      cloudUpdatesEntitled: false,
      warnings: [
        `Offline grace period of ${graceDays} days has elapsed. Reconnect to internet to renew offline token. No data has been deleted.`,
      ],
      dataPreserved: true,
    };
  }

  if (!options.isOnline && daysUntilGraceExpiry <= 3) {
    warnings.push(`Offline license requires internet re-verification within ${Math.max(0, daysUntilGraceExpiry)} day(s).`);
    return {
      valid: true,
      accessMode: 'full',
      status: 'valid_grace_warning',
      daysUntilGraceExpiry: Math.max(0, daysUntilGraceExpiry),
      daysUntilSubscriptionExpiry,
      cloudUpdatesEntitled,
      warnings,
      dataPreserved: true,
    };
  }

  return {
    valid: true,
    accessMode: 'full',
    status: 'valid',
    daysUntilGraceExpiry: Math.max(0, daysUntilGraceExpiry),
    daysUntilSubscriptionExpiry,
    cloudUpdatesEntitled,
    warnings,
    dataPreserved: true,
  };
}
