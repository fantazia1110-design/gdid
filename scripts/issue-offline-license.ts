#!/usr/bin/env npx tsx
/**
 * BRAVO ERP 2027 — Standalone Zero-Server Offline License Key Generator (Ed25519)
 *
 * Usage:
 *   npx tsx scripts/issue-offline-license.ts \
 *     --slug=my-factory \
 *     --company="مصنع النور للعطور" \
 *     --type=lifetime \
 *     --seats=25 \
 *     --grace=36500 \
 *     --device=web-abc123def456
 *
 * Verify an existing key offline:
 *   npx tsx scripts/issue-offline-license.ts --verify="BRAVO-LIC-V1...." [--device=web-abc123def456]
 */
import { issueSignedLicense, sha256Hex, verifySignedLicense, type SaleType, type SignedLicensePayload } from '../packages/core/src';
import { getPlatformKeyring } from '../packages/db/src/keyring';
import { decodeOfflineLicenseString, encodeOfflineLicenseString } from '../packages/services/src/network-license.service';

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const arg of argv) {
    if (!arg.startsWith('--')) continue;
    const eq = arg.indexOf('=');
    if (eq === -1) out[arg.slice(2)] = 'true';
    else out[arg.slice(2, eq)] = arg.slice(eq + 1);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const ring = getPlatformKeyring(args['data-dir']);

if (args.verify) {
  const token = decodeOfflineLicenseString(args.verify);
  const res = verifySignedLicense(token, {
    publicKeyPem: ring.licensePublicKeyPem,
    deviceFingerprint: args.device || undefined,
    isOnline: false,
  });
  console.log(JSON.stringify({ valid: res.valid, status: res.status, accessMode: res.accessMode, payload: token.payload, warnings: res.warnings }, null, 2));
  process.exit(res.valid ? 0 : 1);
}

const slug = (args.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
const company = (args.company || '').trim();
if (!slug || !company) {
  console.error('Usage: npx tsx scripts/issue-offline-license.ts --slug=bravo-elite --company="Company Name" [--type=lifetime|annual|monthly] [--seats=20] [--days=365] [--grace=36500] [--device=DEVICE_ID]');
  process.exit(1);
}

const saleType = (['monthly', 'annual', 'lifetime'].includes(args.type) ? args.type : 'lifetime') as SaleType;
const seatLimit = Math.max(1, Number(args.seats || 15));
const durationDays = saleType === 'lifetime' ? null : Math.max(1, Number(args.days || (saleType === 'annual' ? 365 : 30)));
const offlineGraceDays = Math.max(1, Number(args.grace || (saleType === 'lifetime' ? 36500 : durationDays ?? 365)));
const now = new Date();
const msDay = 24 * 60 * 60 * 1000;
const licenseKey = `BRV-${slug.toUpperCase().slice(0, 6)}-${now.getUTCFullYear()}-${sha256Hex(`${slug}:${now.getTime()}:${Math.random()}`).slice(0, 8).toUpperCase()}`;

const payload: SignedLicensePayload = {
  licenseKey,
  tenantId: `offline-${slug}`,
  tenantSlug: slug,
  companyName: company,
  planCode: args.plan || (saleType === 'lifetime' ? 'pro_lifetime' : saleType === 'annual' ? 'enterprise_annual' : 'growth_monthly'),
  saleType,
  seatLimit,
  offlineGraceDays,
  issuedAt: now.toISOString(),
  lastOnlineVerifiedAt: now.toISOString(),
  expiresAt: durationDays ? new Date(now.getTime() + durationDays * msDay).toISOString() : null,
  cloudUpdatesUntil: new Date(now.getTime() + Number(args['updates-days'] || 365) * msDay).toISOString(),
  includesCloudSync: args.cloud === 'true',
  maxVersionAllowed: args['max-version'] || null,
  deviceFingerprint: args.device || null,
};

const token = issueSignedLicense(payload, ring.licensePrivateKeyPem);
const activationKey = encodeOfflineLicenseString(token);

console.log('=== BRAVO ERP 2027 — Signed Offline License (Ed25519) ===');
console.log(`License ID : ${licenseKey}`);
console.log(`Company    : ${company} (${slug})`);
console.log(`Type/Seats : ${saleType} | ${seatLimit} seats | grace ${offlineGraceDays} days`);
console.log(`Device Lock: ${payload.deviceFingerprint || 'ANY DEVICE'}`);
console.log(`Expires At : ${payload.expiresAt || 'PERPETUAL (LIFETIME)'}`);
console.log(`Public Key : ${sha256Hex(ring.licensePublicKeyPem).slice(0, 24).toUpperCase()}`);
console.log('\nActivation Key (copy & send to customer):');
console.log(activationKey);
