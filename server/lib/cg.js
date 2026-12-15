// Shared CoinGecko helpers. The API key lives only in this server's
// environment (COINGECKO_API_KEY) and is never sent to the app.

const CG = 'https://pro-api.coingecko.com/api/v3';

export async function cg(path) {
  const r = await fetch(CG + path, {
    headers: { 'x-cg-pro-api-key': process.env.COINGECKO_API_KEY, accept: 'application/json' },
  });
  if (!r.ok) throw new Error(`CoinGecko ${r.status} on ${path.split('?')[0]}`);
  return r.json();
}

export const num = (v) => (v === null || v === undefined || v === '' ? 0 : Number(v));

export const isSolanaAddress = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);

// What one wallet actually made on one token, from CoinGecko's wallet PnL.
export async function tokenResult(wallet, token) {
  const pnl = await cg(`/onchain/wallets/${wallet}/pnl?networks=solana`);
  const stats = pnl?.data?.attributes?.token_stats || [];
  const t = stats.find((s) => s.address === token);
  if (!t) return null;
  const spent = num(t.total_buy_usd);
  const made = num(t.realized_pnl_usd) + num(t.unrealized_pnl_usd);
  return {
    wallet,
    spentUsd: spent,
    pnlUsd: made,
    multiple: spent > 0 ? (spent + made) / spent : null,
    avgBuy: num(t.average_buy_price_usd),
    avgSell: num(t.average_sell_price_usd),
    buys: num(t.total_buy_count),
    sells: num(t.total_sell_count),
  };
}

export function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'content-type');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
}

// A buyer's result from a pool's own recent trades: what they paid, what they
// sold for, and what they still hold at today's price.
export function resultFromTrades(rows, wallet, token, priceNow) {
  let spent = 0, got = 0, bought = 0, sold = 0;
  for (const x of rows) {
    const a = x.attributes;
    if (a.tx_from_address !== wallet) continue;
    const usd = Number(a.volume_in_usd) || 0;
    if (a.to_token_address === token) { spent += usd; bought += Number(a.to_token_amount) || 0; }
    else if (a.from_token_address === token) { got += usd; sold += Number(a.from_token_amount) || 0; }
  }
  if (spent <= 0) return null;
  const value = got + Math.max(0, bought - sold) * priceNow;
  return { wallet, spentUsd: spent, pnlUsd: value - spent, multiple: value / spent, source: 'pool-trades' };
}
