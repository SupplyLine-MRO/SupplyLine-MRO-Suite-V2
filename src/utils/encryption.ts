import crypto from 'crypto';
import { env } from '../config/env';

/**
 * Production-grade encryption utilities using AES-256-GCM.
 *
 * SECURITY NOTES:
 * - AES-256-GCM provides authenticated encryption (confidentiality + integrity)
 * - Each encryption operation uses a unique random IV (nonce)
 * - GCM mode produces an authentication tag to detect tampering
 * - Key is derived from env and must be exactly 256 bits (32 bytes / 64 hex chars)
 *
 * DO NOT USE:
 * - AES-ECB (no IV, deterministic, reveals patterns)
 * - AES-CBC without HMAC (vulnerable to padding oracle attacks)
 * - DES/3DES (deprecated, insufficient key length)
 * - RC4 (broken)
 * - MD5 or SHA1 for any security purpose
 * - crypto-js library (uses AES-CBC by default, no authenticated encryption)
 */

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16; // 128-bit IV for GCM
const AUTH_TAG_LENGTH = 16; // 128-bit authentication tag
const KEY_LENGTH = 32; // 256-bit key

function getEncryptionKey(): Buffer {
  const keyHex = env.ENCRYPTION_KEY;
  if (keyHex.length !== 64) {
    throw new Error('ENCRYPTION_KEY must be exactly 64 hex characters (256 bits)');
  }
  return Buffer.from(keyHex, 'hex');
}

/**
 * Encrypt plaintext using AES-256-GCM.
 * Returns: base64(IV + authTag + ciphertext)
 */
export function encrypt(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  // Format: IV (16 bytes) + AuthTag (16 bytes) + Ciphertext
  const combined = Buffer.concat([iv, authTag, encrypted]);
  return combined.toString('base64');
}

/**
 * Decrypt ciphertext encrypted with AES-256-GCM.
 * Expects: base64(IV + authTag + ciphertext)
 */
export function decrypt(encryptedBase64: string): string {
  const key = getEncryptionKey();
  const combined = Buffer.from(encryptedBase64, 'base64');

  if (combined.length < IV_LENGTH + AUTH_TAG_LENGTH + 1) {
    throw new Error('Invalid encrypted data: too short');
  }

  const iv = combined.subarray(0, IV_LENGTH);
  const authTag = combined.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
  const ciphertext = combined.subarray(IV_LENGTH + AUTH_TAG_LENGTH);

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}

/**
 * Hash a value using SHA-256 for non-reversible storage (e.g., indexing encrypted fields).
 * NOT for passwords — use bcrypt for passwords.
 */
export function hashSHA256(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

/**
 * Generate a cryptographically secure random token.
 */
export function generateSecureToken(bytes: number = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Constant-time string comparison to prevent timing attacks.
 */
export function secureCompare(a: string, b: string): boolean {
  if (a.length !== b.length) {
    // Still do a comparison to maintain constant time behavior
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(a, 'utf8'); // intentionally same to keep constant time
    crypto.timingSafeEqual(bufA, bufB);
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

/**
 * Derive an encryption key from a password using PBKDF2.
 * Use this when you need to derive keys from user-supplied passwords.
 */
export function deriveKey(
  password: string,
  salt: Buffer,
  iterations: number = 600000, // OWASP 2023 recommendation for PBKDF2-SHA256
  keyLength: number = KEY_LENGTH
): Buffer {
  return crypto.pbkdf2Sync(password, salt, iterations, keyLength, 'sha256');
}

/**
 * Generate a random salt for key derivation.
 */
export function generateSalt(length: number = 32): Buffer {
  return crypto.randomBytes(length);
}
