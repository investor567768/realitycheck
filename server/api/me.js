// POST /api/me  { wallet, message, signed }
// "Your reality": the wallet owner signs a message, then we read that
// wallet's real memecoin record from CoinGecko's wallet PnL. Everyone sees
// other people's wins; this shows your own numbers, losses included.

import { cg, cors, isSolanaAddress, num } from '../lib/cg.js';
import { freshMessage, signedByWallet } from '../lib/sig.js';

// SOL and dollar stablecoins are money, not memecoin bets.
const NOT_BETS = new Set([
  'So11111111111111111111111111111111111111112',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo',
]);

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  try {
    const { wallet, message, signed } = req.body || {};
    if (!isSolanaAddress(wallet || '')) return res.status(400).json({ error: 'Wallet address is not valid.' });
    if (!freshMessage(message, [wallet, 'my record'])) {
      return res.status(400).json({ error: 'The signed message is missing details or has expired. Try again.' });
    }
    if (!signedByWallet(wallet, message, signed)) {
      return res.status(401).json({ error: 'Signature did not match this wallet.' });
    }

    const pnl = await cg(`/onchain/wallets/${wallet}/pnl?networks=solana`);
    const stats = pnl?.data?.attributes?.token_stats || [];
    const coins = stats
      .filter((t) => !NOT_BETS.has(t.address) && num(t.total_buy_usd) >= 1)
      .map((t) => {
        const spent = num(t.total_buy_usd);
        const pnlUsd = num(t.realized_pnl_usd) + num(t.unrealized_pnl_usd);
        return { token: t.address, symbol: t.symbol || 'Token', spentUsd: spent, pnlUsd, multiple: (spent + pnlUsd) / spent };
      });

    const n = coins.length;
    const won = coins.filter((c) => c.multiple > 1.02).length;
    const lost = coins.filter((c) => c.multiple < 0.98).length;
    const wiped = coins.filter((c) => c.multiple <= 0.1).length;
    const spent = coins.reduce((s, c) => s + c.spentUsd, 0);
    const net = coins.reduce((s, c) => s + c.pnlUsd, 0);
    const byMultiple = coins.filter((c) => c.spentUsd >= 5).sort((a, b) => b.multiple - a.multiple);
    const round = (c) => c && { symbol: c.symbol, token: c.token, multiple: Math.round(c.multiple * 100) / 100, pnlUsd: Math.round(c.pnlUsd * 100) / 100 };

    let line = "CoinGecko has no memecoin trades for this wallet yet.";
    if (n) {
      line = `${n} coins traded: ${won} won, ${lost} lost, ${n - won - lost} about even. ` +
        `Net ${net >= 0 ? '+' : '−'}$${Math.abs(Math.round(net)).toLocaleString('en-US')} on $${Math.round(spent).toLocaleString('en-US')} put in.` +
        (wiped ? ` ${wiped} went down 90% or more.` : '');
    }

    return res.status(200).json({
      verified: true,
      wallet,
      record: {
        coins: n, won, lost, aboutEven: n - won - lost, wipedOut: wiped,
        spentUsd: Math.round(spent * 100) / 100,
        netUsd: Math.round(net * 100) / 100,
        best: round(byMultiple[0]),
        worst: round(byMultiple[byMultiple.length - 1]),
      },
      line,
      source: 'Data provided by CoinGecko', sourceUrl: 'https://www.coingecko.com',
    });
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e) });
  }
}
