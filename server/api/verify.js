// POST /api/verify  { wallet, token, message, signed }
// "Prove it": the wallet owner signs a short message in their wallet
// (Mobile Wallet Adapter). We check the signature against the wallet
// address, then return that wallet's real result on the token.
// No transaction, no fee, nothing leaves the wallet.

import { cors, isSolanaAddress, tokenResult } from '../lib/cg.js';
import { freshMessage, signedByWallet } from '../lib/sig.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  try {
    const { wallet, token, message, signed } = req.body || {};
    if (!isSolanaAddress(wallet || '') || !isSolanaAddress(token || '')) {
      return res.status(400).json({ error: 'Wallet or token address is not valid.' });
    }
    if (!freshMessage(message, [wallet, token])) {
      return res.status(400).json({ error: 'The signed message is missing details or has expired. Try again.' });
    }
    if (!signedByWallet(wallet, message, signed)) {
      return res.status(401).json({ error: 'Signature did not match this wallet.' });
    }
    const result = await tokenResult(wallet, token);
    return res.status(200).json({ verified: true, wallet, token, result, source: 'Data provided by CoinGecko', sourceUrl: 'https://www.coingecko.com' });
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e) });
  }
}
