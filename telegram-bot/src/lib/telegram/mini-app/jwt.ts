// src/lib/telegram/mini-app/jwt.ts
//
// Tiny HS256 JWT signer/verifier using Web Crypto (Edge-safe).
//
// Why hand-rolled instead of `jsonwebtoken`?
//   - The auth route runs on the Edge runtime, where Node-only deps fail.
//   - The library that is Edge-safe (`jose`) is fine, but it's a whole
//     dependency just for HS256.
//   - HS256 is two HMACs and a base64url encode — easy to audit.
//
// Token shape:
//   header  = { alg: 'HS256', typ: 'JWT' }
//   payload = { sub, chat_id, telegram_user_id, profile_id, auth_date, iat, exp }
//
// `iat`/`exp` are populated at sign time. `exp` defaults to 24h, overridable.

export interface SessionClaims {
  sub: string;
  chat_id: number | null;
  telegram_user_id: string | null;
  profile_id: string | null;
  auth_date: number;
  iat: number;
  exp: number;
}

const encoder = new TextEncoder();

function bytesToBase64Url(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < view.length; i++) {
    const byte = view[i];
    if (byte === undefined) continue;
    bin += String.fromCharCode(byte);
  }
  const b64 = btoa(bin);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function stringToBase64Url(str: string): string {
  return bytesToBase64Url(encoder.encode(str).buffer as ArrayBuffer);
}

function base64UrlToString(input: string): string {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const b64 = (input + pad).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const view = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    const charCode = bin.charCodeAt(i);
    view[i] = charCode;
  }
  return new TextDecoder().decode(view.buffer as ArrayBuffer);
}

function base64UrlToBytes(input: string): ArrayBuffer {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const b64 = (input + pad).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer as ArrayBuffer;
}

async function getKey(secret: string): Promise<CryptoKey> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('crypto.subtle is unavailable in this runtime');
  return subtle.importKey(
    'raw',
    encoder.encode(secret).buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export interface SignOptions {
  /** Token lifetime in seconds. Default 86400 (24h). */
  expiresInSeconds?: number;
}

export async function signSession(
  claims: Omit<SessionClaims, 'iat' | 'exp'>,
  secret: string,
  options: SignOptions = {},
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + (options.expiresInSeconds ?? 86400);
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload: SessionClaims = { ...claims, iat: now, exp };

  const headerB64 = stringToBase64Url(JSON.stringify(header));
  const payloadB64 = stringToBase64Url(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;

  const subtle = globalThis.crypto.subtle;
  if (!subtle) throw new Error('crypto.subtle is unavailable in this runtime');
  const key = await getKey(secret);
  const sigBuf = await subtle.sign(
    'HMAC',
    key,
    encoder.encode(signingInput).buffer as ArrayBuffer,
  );
  const sigB64 = bytesToBase64Url(sigBuf);

  return `${signingInput}.${sigB64}`;
}

export async function verifySession(
  token: string,
  secret: string,
): Promise<SessionClaims | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    if (!headerB64 || !payloadB64 || !sigB64) return null;
    const signingInput = `${headerB64}.${payloadB64}`;
    const subtle = globalThis.crypto.subtle;
    if (!subtle) return null;
    const key = await getKey(secret);
    const ok = await subtle.verify(
      'HMAC',
      key,
      base64UrlToBytes(sigB64),
      encoder.encode(signingInput).buffer as ArrayBuffer,
    );
    if (!ok) return null;

    const payload = JSON.parse(base64UrlToString(payloadB64)) as SessionClaims;
    if (typeof payload.exp !== 'number') return null;
    if (Math.floor(Date.now() / 1000) >= payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}
