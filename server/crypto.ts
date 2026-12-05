import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const ADMIN_EMAILS = new Set([
  'akbarjonilhomov17@gmail.com',
  'lenzydev@gmail.com',
]);

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.has(email.trim().toLowerCase());
}

function loadOrCreateRuntimeSecrets(): { sessionSecret: string; encryptionKey: string } {
  const envSession = process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : '';
  const envEnc = process.env.ENCRYPTION_KEY && process.env.ENCRYPTION_KEY.length >= 16
    ? process.env.ENCRYPTION_KEY
    : '';
  if (envSession && envEnc) {
    return { sessionSecret: envSession, encryptionKey: envEnc };
  }

  const keyFile = '/tmp/.lenzy-ephemeral-keys.json';
  try {
    if (fs.existsSync(keyFile)) {
      const saved = JSON.parse(fs.readFileSync(keyFile, 'utf8')) as {
        sessionSecret?: string;
        encryptionKey?: string;
      };
      if (saved.sessionSecret && saved.encryptionKey) {
        return {
          sessionSecret: envSession || saved.sessionSecret,
          encryptionKey: envEnc || saved.encryptionKey,
        };
      }
    }
  } catch {
    // recreate cleanly
  }

  const generated = {
    sessionSecret: envSession || crypto.randomBytes(32).toString('hex'),
    encryptionKey: envEnc || crypto.randomBytes(32).toString('hex'),
  };
  try {
    fs.writeFileSync(keyFile, JSON.stringify(generated), { mode: 0o600 });
  } catch {
    // ignore read-only /tmp errors
  }
  return generated;
}

const RUNTIME_SECRETS = loadOrCreateRuntimeSecrets();
const SESSION_SECRET_KEY = RUNTIME_SECRETS.sessionSecret;
const RAW_ENCRYPTION_KEY = RUNTIME_SECRETS.encryptionKey;

const AES_KEY = crypto.createHash('sha256').update(RAW_ENCRYPTION_KEY).digest();

export function encryptSensitiveString(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', AES_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSensitiveString(ciphertext: string): string {
  const parts = ciphertext.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    AES_KEY,
    Buffer.from(ivHex, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function hashVerificationCode(email: string, code: string): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET_KEY)
    .update(`${email.toLowerCase()}:${code}`)
    .digest('hex');
}

export function verifyHmacCode(email: string, code: string, expectedHash: string): boolean {
  const candidate = hashVerificationCode(email, code);
  const a = Buffer.from(candidate, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 999999));
}

export interface SessionPayload {
  uid: string;
  email: string;
  username?: string;
  emailVerified: boolean;
  authMethod: 'google' | 'gmail_code' | 'telegram';
  exp: number;
  type: 'session' | '2fa_challenge';
}

export function signToken(payload: Omit<SessionPayload, 'exp'>, ttlSeconds = 60 * 60 * 24 * 7): string {
  const full: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET_KEY)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string, expectedType: 'session' | '2fa_challenge' = 'session'): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET_KEY)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || parsed.type !== expectedType) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function signTicketToken<T extends Record<string, unknown>>(kind: string, data: T, ttlSeconds = 600): string {
  const full = {
    kind,
    data,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET_KEY)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyTicketToken<T>(token: string, expectedKind: string): T | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET_KEY)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      kind?: string;
      data?: T;
      exp?: number;
    };
    if (!parsed || parsed.kind !== expectedKind || !parsed.data || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

// --- RFC 6238 TOTP (Base32 Secret + 6-digit 30s window) ---
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(): string {
  const bytes = crypto.randomBytes(20);
  let bits = '';
  for (const byte of bytes) {
    bits += byte.toString(2).padStart(8, '0');
  }
  let base32 = '';
  for (let i = 0; i + 5 <= bits.length; i += 5) {
    base32 += BASE32_ALPHABET[parseInt(bits.slice(i, i + 5), 2)];
  }
  return base32;
}

function decodeBase32(secret: string): Buffer {
  const clean = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx !== -1) bits += idx.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

export function computeTotpAt(secret: string, counter: number): string {
  const key = decodeBase32(secret);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secret: string, code: string): boolean {
  const sanitized = code.trim();
  if (!/^\d{6}$/.test(sanitized)) return false;
  const nowCounter = Math.floor(Date.now() / 1000 / 30);
  for (let delta = -1; delta <= 1; delta++) {
    const expected = computeTotpAt(secret, nowCounter + delta);
    if (crypto.timingSafeEqual(Buffer.from(sanitized), Buffer.from(expected))) {
      return true;
    }
  }
  return false;
}

export function buildOtpAuthUri(email: string, secret: string): string {
  const issuer = encodeURIComponent('LenzyLauncher');
  const account = encodeURIComponent(email);
  return `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&digits=6&period=30`;
}

// --- Firebase ID Token Verification (via Google JWKS, no IAM required) ---
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

export interface VerifiedFirebaseClaims {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  projectId: string,
): Promise<VerifiedFirebaseClaims | null> {
  try {
    const { payload } = await jwtVerify(idToken, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    const uid = typeof payload.sub === 'string' ? payload.sub : '';
    const email = typeof payload.email === 'string' ? payload.email : '';
    const emailVerified = payload.email_verified === true;
    const name = typeof payload.name === 'string' ? payload.name : undefined;
    const picture = typeof payload.picture === 'string' ? payload.picture : undefined;
    if (!uid || !email) return null;
    return { uid, email, emailVerified, name, picture };
  } catch {
    return null;
  }
}
