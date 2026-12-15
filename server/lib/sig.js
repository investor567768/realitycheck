// Checks that a message was signed by the owner of a Solana wallet.
// Wallets return either the bare 64-byte Ed25519 signature or the message
// with the signature attached, so both layouts are accepted.

import crypto from 'node:crypto';

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58Decode(s) {
  let n = 0n;
  for (const c of s) {
    const i = B58.indexOf(c);
    if (i < 0) throw new Error('bad base58');
    n = n * 58n + BigInt(i);
  }
  const bytes = [];
  while (n > 0n) { bytes.unshift(Number(n % 256n)); n /= 256n; }
  for (const c of s) { if (c === '1') bytes.unshift(0); else break; }
  return Buffer.from(bytes);
}

export function signedByWallet(wallet, message, signedBase64) {
  const pub = base58Decode(wallet);
  if (pub.length !== 32) return false;
  const key = crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: pub.toString('base64url') }, format: 'jwk' });
  const msg = Buffer.from(String(message), 'utf8');
  const payload = Buffer.from(String(signedBase64 || ''), 'base64');
  const candidates = [];
  if (payload.length === 64) candidates.push(payload);
  if (payload.length >= 64) {
    candidates.push(payload.subarray(payload.length - 64));
    candidates.push(payload.subarray(0, 64));
  }
  return candidates.some((sig) => { try { return crypto.verify(null, msg, key, sig); } catch { return false; } });
}

// The signed message must name the wallet (and any extra words) and be recent.
export function freshMessage(message, mustInclude) {
  const m = String(message || '');
  const ts = Date.parse((m.match(/at (\S+)$/) || [])[1] || '');
  return mustInclude.every((w) => m.includes(w)) && ts && Math.abs(Date.now() - ts) <= 10 * 60 * 1000;
}
