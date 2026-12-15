// GET /api/board
// Today's flexes: CoinGecko's trending Solana pools, each with how far the
// coin moved in 24h and what its recent buyers are actually sitting on,
// worked out from the pool's own trades.

import { cg, cors, resultFromTrades } from '../lib/cg.js';

const COINS = 8;

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  try {
    const trending = await cg('/onchain/networks/solana/trending_pools?duration=24h&page=1');
    const pools = (trending?.data || []).slice(0, 20);

    // One entry per token, skipping SOL and stablecoins on the base side.
    const skip = new Set([
      'So11111111111111111111111111111111111111112',
      'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
      'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
    ]);
    const picked = [];
    const seen = new Set();
    for (const p of pools) {
      const token = String(p.relationships?.base_token?.data?.id || '').replace(/^solana_/, '');
      if (!token || skip.has(token) || seen.has(token)) continue;
      seen.add(token);
      picked.push({ p, token });
      if (picked.length >= COINS) break;
    }

    const coins = await Promise.all(picked.map(async ({ p, token }) => {
      const a = p.attributes;
      const priceNow = Number(a.base_token_price_usd) || 0;
      const change24h = Number(a.price_change_percentage?.h24);
      let sampled = 0, inLoss = 0, inProfit = 0, median = null;
      try {
        const t = await cg(`/onchain/networks/solana/pools/${a.address}/trades`);
        const rows = t?.data || [];
        const buyers = [...new Set(rows.filter((x) => x.attributes.to_token_address === token).map((x) => x.attributes.tx_from_address))];
        const results = buyers.map((w) => resultFromTrades(rows, w, token, priceNow)).filter((r) => r && r.spentUsd > 1);
        sampled = results.length;
        inLoss = results.filter((r) => r.multiple < 0.98).length;
        inProfit = results.filter((r) => r.multiple > 1.02).length;
        const m = results.map((r) => r.multiple).sort((x, y) => x - y);
        median = m.length ? m[Math.floor(m.length / 2)] : null;
      } catch { /* show the coin without a buyer score */ }
      return {
        token,
        symbol: String(a.name || '').split(' / ')[0] || 'Token',
        change24h: Number.isFinite(change24h) ? change24h : null,
        buyers: sampled,
        inLossPct: sampled ? Math.round((inLoss / sampled) * 100) : null,
        inProfitPct: sampled ? Math.round((inProfit / sampled) * 100) : null,
        medianMultiple: median,
      };
    }));

    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({ updated: new Date().toISOString(), coins, source: 'Data provided by CoinGecko', sourceUrl: 'https://www.coingecko.com' });
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e) });
  }
}
