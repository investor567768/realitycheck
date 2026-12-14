// POST /api/verify  { wallet, token, message, signed }
// "Prove it": the wallet owner signs a short message in their wallet
// (Mobile Wallet Adapter). We check the Ed25519 signature against the
// wallet address, then return that wallet's real result on the token.
// No transaction, no fee, nothing leaves the wallet.

import crypto from 'node:crypto';
import { cors, isSolanaAddress, tokenResult } from '../lib/cg.js';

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

function verifyEd25519(pubKey, msg, sig) {
  const key = crypto.createPublicKey({
    key: { kty: 'OKP', crv: 'Ed25519', x: pubKey.toString('base64url') },
    format: 'jwk',
  });
  return crypto.verify(null, msg, key, sig);
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  try {
    const { wallet, token, message, signed } = req.body || {};
    if (!isSolanaAddress(wallet || '') || !isSolanaAddress(token || '')) {
      return res.status(400).json({ error: 'Wallet or token address is not valid.' });
    }
    // The message must name this wallet and token and be recent.
    const m = String(message || '');
    const ts = Date.parse((m.match(/at (\S+)$/) || [])[1] || '');
    if (!m.includes(wallet) || !m.includes(token) || !ts || Math.abs(Date.now() - ts) > 10 * 60 * 1000) {
      return res.status(400).json({ error: 'The signed message is missing details or has expired. Try again.' });
    }

    const pub = base58Decode(wallet);
    const msg = Buffer.from(m, 'utf8');
    const payload = Buffer.from(String(signed || ''), 'base64');
    // Wallets return either the bare 64-byte signature or the message with
    // the signature attached, so accept each layout.
    const candidates = [];
    if (payload.length === 64) candidates.push(payload);
    if (payload.length >= 64) {
      candidates.push(payload.subarray(payload.length - 64));
      candidates.push(payload.subarray(0, 64));
    }
    const ok = pub.length === 32 && candidates.some((sig) => {
      try { return verifyEd25519(pub, msg, sig); } catch { return false; }
    });
    if (!ok) return res.status(401).json({ error: 'Signature did not match this wallet.' });

    const result = await tokenResult(wallet, token);
    return res.status(200).json({
      verified: true,
      wallet,
      token,
      result, // null means this wallet never traded the token
      source: 'Data by CoinGecko',
    });
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e) });
  }
}
