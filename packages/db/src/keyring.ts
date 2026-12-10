import fs from 'node:fs';
import path from 'node:path';
import { generateEd25519KeyPair, randomToken } from '@bravo/core';

export interface PlatformKeyring {
  sessionSecret: string;
  backupMasterKey: string;
  licensePrivateKeyPem: string;
  licensePublicKeyPem: string;
  updatePrivateKeyPem: string;
  updatePublicKeyPem: string;
}

const g = globalThis as unknown as { __bravoKeyring?: PlatformKeyring };

export function getDataDir(): string {
  const configured = process.env.BRAVO_DATA_DIR;
  if (configured) return path.resolve(configured);
  // Always resolve relative to monorepo root
  const cwd = process.cwd();
  if (cwd.endsWith(path.join('apps', 'web'))) {
    return path.resolve(cwd, '..', '..', 'data');
  }
  return path.resolve(cwd, 'data');
}

/**
 * Loads cryptographic secrets strictly from environment variables in production,
 * or generates & persists git-ignored local keys under `data/keys/keyring.json` for development/sandbox.
 * Zero secrets are ever hardcoded in source code.
 */
export function getPlatformKeyring(customDataDir?: string): PlatformKeyring {
  if (!customDataDir && g.__bravoKeyring) return g.__bravoKeyring;

  if (
    process.env.BRAVO_SESSION_SECRET &&
    process.env.BRAVO_BACKUP_MASTER_KEY &&
    process.env.BRAVO_LICENSE_PRIVATE_KEY_PEM &&
    process.env.BRAVO_LICENSE_PUBLIC_KEY_PEM &&
    process.env.BRAVO_UPDATE_PRIVATE_KEY_PEM &&
    process.env.BRAVO_UPDATE_PUBLIC_KEY_PEM
  ) {
    const ring: PlatformKeyring = {
      sessionSecret: process.env.BRAVO_SESSION_SECRET,
      backupMasterKey: process.env.BRAVO_BACKUP_MASTER_KEY,
      licensePrivateKeyPem: process.env.BRAVO_LICENSE_PRIVATE_KEY_PEM.replace(/\\n/g, '\n'),
      licensePublicKeyPem: process.env.BRAVO_LICENSE_PUBLIC_KEY_PEM.replace(/\\n/g, '\n'),
      updatePrivateKeyPem: process.env.BRAVO_UPDATE_PRIVATE_KEY_PEM.replace(/\\n/g, '\n'),
      updatePublicKeyPem: process.env.BRAVO_UPDATE_PUBLIC_KEY_PEM.replace(/\\n/g, '\n'),
    };
    if (!customDataDir) g.__bravoKeyring = ring;
    return ring;
  }

  const keysDir = path.join(customDataDir ?? getDataDir(), 'keys');
  const keyFile = path.join(keysDir, 'keyring.json');

  if (fs.existsSync(keyFile)) {
    const loaded = JSON.parse(fs.readFileSync(keyFile, 'utf8')) as PlatformKeyring;
    if (!customDataDir) g.__bravoKeyring = loaded;
    return loaded;
  }

  fs.mkdirSync(keysDir, { recursive: true });
  const licenseKp = generateEd25519KeyPair();
  const updateKp = generateEd25519KeyPair();
  const generated: PlatformKeyring = {
    sessionSecret: randomToken(48),
    backupMasterKey: randomToken(48),
    licensePrivateKeyPem: licenseKp.privateKeyPem,
    licensePublicKeyPem: licenseKp.publicKeyPem,
    updatePrivateKeyPem: updateKp.privateKeyPem,
    updatePublicKeyPem: updateKp.publicKeyPem,
  };
  fs.writeFileSync(keyFile, JSON.stringify(generated, null, 2), { mode: 0o600 });
  if (!customDataDir) g.__bravoKeyring = generated;
  return generated;
}

export function resetCachedKeyring(): void {
  g.__bravoKeyring = undefined;
}
