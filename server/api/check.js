// GET /api/check?token=<solana token address>
// Hype: how far the coin moved. Reality: what a sample of real recent
// buyers actually made on it, from each wallet's CoinGecko PnL.

import { cg, cors, isSolanaAddress, resultFromTrades, tokenResult } from '../lib/cg.js';

const SAMPLE = 20;

async function inBatches(items, size, fn) {
  const out = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await Promise.allSettled(items.slice(i, i + size).map(fn))));
  }
  return out;
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  const token = String(req.query.token || '').trim();
  if (!isSolanaAddress(token)) {
    return res.status(400).json({ error: 'That is not a Solana token address.' });
  }
  try {
    // 1. The token's most liquid pool and its symbol.
    const pools = await cg(`/onchain/networks/solana/tokens/${token}/pools?page=1`);
    const top = pools?.data?.[0];
    if (!top) return res.status(404).json({ error: 'No trading pool found for this token.' });
    const poolAddr = top.attributes.address;
    const isBase = top.relationships?.base_token?.data?.id === `solana_${token}`;
    const symbol = String(top.attributes.name || '').split(' / ')[isBase ? 0 : 1] || 'Token';
    const priceNow = Number(isBase ? top.attributes.base_token_price_usd : top.attributes.quote_token_price_usd) || 0;

    // 2. Hype: lowest low to highest high over up to 30 daily candles.
    const ohlcv = await cg(`/onchain/networks/solana/pools/${poolAddr}/ohlcv/day?aggregate=1&limit=30&currency=usd&token=base`);
    const candles = ohlcv?.data?.attributes?.ohlcv_list || [];
    let low = Infinity, high = 0, lowAt = 0, highAt = 0;
    for (const [t, , h, l] of candles) {
      if (l > 0 && l < low) { low = l; lowAt = t; }
      if (h > high) { high = h; highAt = t; }
    }
    const hype = low < Infinity && low > 0 ? high / low : null;

    // 3. Reality: recent buyers on the pool, then each one's PnL on this token.
    const trades = await cg(`/onchain/networks/solana/pools/${poolAddr}/trades`);
    const rows = trades?.data || [];
    const buyers = [...new Set(rows.filter((x) => x.attributes.kind === 'buy').map((x) => x.attributes.tx_from_address))].slice(0, SAMPLE);
    const since = rows.length ? rows[rows.length - 1].attributes.block_timestamp : null;

    const fromPool = (w) => resultFromTrades(rows, w, token, priceNow);

    const settled = await inBatches(buyers, 10, (w) => tokenResult(w, token));
    const allResults = buyers
      .map((w, i) => {
        const s = settled[i];
        const r = s.status === 'fulfilled' && s.value && s.value.spentUsd > 1 ? s.value : fromPool(w);
        return r && r.spentUsd > 1 ? r : null;
      })
      .filter(Boolean);

    // Leave out bots and market makers: a person doesn't put $250k+ into one
    // memecoin or trade it 500+ times. They would skew every number.
    const isBot = (r) => r.spentUsd > 250000 || (r.buys || 0) + (r.sells || 0) > 500;
    const botsExcluded = allResults.filter(isBot).length;
    const results = allResults.filter((r) => !isBot(r));

    const n = results.length;
    const multiples = results.map((r) => r.multiple).filter((m) => m !== null).sort((a, b) => a - b);
    const reality = {
      sampled: n,
      inLoss: results.filter((r) => r.multiple !== null && r.multiple < 0.98).length,
      inProfit: results.filter((r) => r.multiple !== null && r.multiple > 1.02).length,
      aboutEven: results.filter((r) => r.multiple !== null && r.multiple >= 0.98 && r.multiple <= 1.02).length,
      botsExcluded,
      over2x: multiples.filter((m) => m >= 2).length,
      over10x: multiples.filter((m) => m >= 10).length,
      medianMultiple: multiples.length ? multiples[Math.floor(multiples.length / 2)] : null,
      bestMultiple: multiples.length ? multiples[multiples.length - 1] : null,
      buyersSince: since,
      // Every wallet behind these numbers, so anyone can check them on
      // Solscan or GMGN. Wallet addresses are public onchain data.
      wallets: results
        .slice()
        .sort((a, b) => (b.multiple ?? 0) - (a.multiple ?? 0))
        .map((r) => ({
          wallet: r.wallet,
          spentUsd: Math.round(r.spentUsd * 100) / 100,
          pnlUsd: Math.round(r.pnlUsd * 100) / 100,
          multiple: r.multiple === null ? null : Math.round(r.multiple * 100) / 100,
          source: r.source === 'pool-trades' ? 'pool trades (recent)' : 'CoinGecko wallet PnL',
        })),
    };

    // 4. The verdict on any flex of this coin.
    let verdict = 'unclear';
    let line = 'Not enough buyer data yet to judge a flex on this coin.';
    if (!rows.length && hype) {
      verdict = 'quiet';
      line = `${symbol} moved ${hype.toFixed(1)}x, but nobody is trading it now. A flex on this coin is a look back at a move that has gone quiet.`;
    }
    if (n >= 5 && hype) {
      // A "catch" is a real gain: 2x, or half the move for coins that moved
      // less than 4x. Recent buyers can't have caught a whole 30-day move, so
      // the verdict is judged on what they actually made, not on the hype.
      const catchAt = Math.min(2, 1 + (hype - 1) / 2);
      const catchLabel = catchAt >= 2 ? '2x' : `${catchAt.toFixed(1)}x`;
      const fullCatch = multiples.filter((m) => m >= catchAt).length;
      verdict = fullCatch / n <= 0.1 ? 'rare' : fullCatch / n <= 0.3 ? 'uncommon' : 'common';
      line = `${symbol} moved ${hype.toFixed(1)}x. Of ${n} real buyers: ${reality.inProfit} in profit, ${reality.inLoss} in loss` +
        `${reality.aboutEven ? `, ${reality.aboutEven} about even` : ''}. ` +
        `${fullCatch === 0 ? 'None' : fullCatch <= Math.max(1, Math.round(n * 0.3)) ? `Only ${fullCatch}` : String(fullCatch)} made ${catchLabel} or more.`;
      reality.catchAt = Math.round(catchAt * 100) / 100;
      reality.catchLabel = catchLabel;
      reality.fullCatch = fullCatch;
    }

    res.setHeader('Cache-Control', 's-maxage=120');
    return res.status(200).json({
      token, symbol, pool: poolAddr,
      hype: { multiple: hype, low, high, lowAt, highAt, days: candles.length, priceNow },
      reality, verdict, line,
      source: 'Data provided by CoinGecko', sourceUrl: 'https://www.coingecko.com',
    });
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e) });
  }
}
