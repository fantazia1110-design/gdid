import crypto from 'node:crypto';

const SCRYPT_KEYLEN = 64;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const MAX_SCRYPT_N = 131072;
const MAX_SCRYPT_R = 16;
const MAX_SCRYPT_P = 8;

function parseScryptHash(storedHash: string): {
  N: number;
  r: number;
  p: number;
  salt: string;
  expected: Buffer;
} | null {
  if (!storedHash) return null;
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return null;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const expectedHex = parts[5];
  if (
    !salt ||
    !expectedHex ||
    !Number.isInteger(N) ||
    !Number.isInteger(r) ||
    !Number.isInteger(p) ||
    N < 1024 ||
    N > MAX_SCRYPT_N ||
    (N & (N - 1)) !== 0 ||
    r < 1 ||
    r > MAX_SCRYPT_R ||
    p < 1 ||
    p > MAX_SCRYPT_P ||
    expectedHex.length % 2 !== 0
  ) {
    return null;
  }
  const expected = Buffer.from(expectedHex, 'hex');
  if (expected.length !== SCRYPT_KEYLEN) return null;
  return { N, r, p, salt, expected };
}

/**
 * Hash a password synchronously using scrypt + random 16-byte salt.
 * Prefer `hashPasswordAsync` on live HTTP request paths to avoid blocking the event loop.
 */
export function hashPassword(password: string): string {
  if (!password || password.length < 6) {
    throw new Error('PASSWORD_TOO_SHORT: Password must be at least 6 characters');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS).toString('hex');
  return `scrypt$16384$8$1$${salt}$${derived}`;
}

/**
 * Non-blocking password hashing executed on the libuv worker thread pool.
 * Prevents CPU stalls during concurrent user signups / password updates.
 */
export async function hashPasswordAsync(password: string): Promise<string> {
  if (!password || password.length < 6) {
    throw new Error('PASSWORD_TOO_SHORT: Password must be at least 6 characters');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt$16384$8$1$${salt}$${derived.toString('hex')}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password) return false;
  const parsed = parseScryptHash(storedHash);
  if (!parsed) return false;
  try {
    const derived = crypto.scryptSync(password, parsed.salt, SCRYPT_KEYLEN, {
      N: parsed.N,
      r: parsed.r,
      p: parsed.p,
      maxmem: 128 * 1024 * 1024,
    });
    if (derived.length !== parsed.expected.length) return false;
    return crypto.timingSafeEqual(derived, parsed.expected);
  } catch {
    return false;
  }
}

/**
 * Non-blocking password verification executed on the libuv worker thread pool.
 * Keeps the Node.js event loop responsive even during massive login storms.
 */
export async function verifyPasswordAsync(password: string, storedHash: string): Promise<boolean> {
  if (!password) return false;
  const parsed = parseScryptHash(storedHash);
  if (!parsed) return false;
  try {
    const derived = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(
        password,
        parsed.salt,
        SCRYPT_KEYLEN,
        { N: parsed.N, r: parsed.r, p: parsed.p, maxmem: 128 * 1024 * 1024 },
        (err, key) => {
          if (err) reject(err);
          else resolve(key);
        }
      );
    });
    if (derived.length !== parsed.expected.length) return false;
    return crypto.timingSafeEqual(derived, parsed.expected);
  } catch {
    return false;
  }
}

export function sha256Hex(data: string | Buffer): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function generateUuid(): string {
  return crypto.randomUUID();
}

export function signHmacToken(payload: Record<string, unknown>, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyHmacToken<T = Record<string, unknown>>(token: string, secret: string): T | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

export interface EncryptedBlob {
  alg: 'aes-256-gcm';
  iv: string;
  authTag: string;
  ciphertext: string;
}

function normalizeAesKey(key: string | Buffer): Buffer {
  if (Buffer.isBuffer(key) && key.length === 32) return key;
  return crypto.createHash('sha256').update(key).digest();
}

export function encryptAesGcm(plaintext: string | Buffer, key: string | Buffer): EncryptedBlob {
  const keyBuf = normalizeAesKey(key);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv);
  const encrypted = Buffer.concat([
    cipher.update(typeof plaintext === 'string' ? Buffer.from(plaintext, 'utf8') : plaintext),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return {
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

export function decryptAesGcm(blob: EncryptedBlob, key: string | Buffer): string {
  if (blob.alg !== 'aes-256-gcm') {
    throw new Error(`UNSUPPORTED_CIPHER: ${blob.alg}`);
  }
  const keyBuf = normalizeAesKey(key);
  const iv = Buffer.from(blob.iv, 'base64');
  const authTag = Buffer.from(blob.authTag, 'base64');
  const ciphertext = Buffer.from(blob.ciphertext, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuf, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

export interface Ed25519KeyPair {
  publicKeyPem: string;
  privateKeyPem: string;
}

export function generateEd25519KeyPair(): Ed25519KeyPair {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKeyPem: publicKey, privateKeyPem: privateKey };
}

export function signEd25519(canonicalPayload: string, privateKeyPem: string): string {
  const sig = crypto.sign(null, Buffer.from(canonicalPayload, 'utf8'), privateKeyPem);
  return sig.toString('base64');
}

export function verifyEd25519(canonicalPayload: string, signatureB64: string, publicKeyPem: string): boolean {
  try {
    return crypto.verify(
      null,
      Buffer.from(canonicalPayload, 'utf8'),
      publicKeyPem,
      Buffer.from(signatureB64, 'base64')
    );
  } catch {
    return false;
  }
}

export function canonicalJson(obj: unknown): string {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return `[${obj.map(canonicalJson).join(',')}]`;
  const record = obj as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(record[k])}`).join(',')}}`;
}
