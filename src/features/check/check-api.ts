// Talks to the Reality Check server, which holds the CoinGecko key.
// The app never contains the key.

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'https://realitycheck-api.vercel.app').replace(/\/$/, '')

export type CheckResult = {
  token: string
  symbol: string
  pool: string
  hype: { multiple: number | null; low: number; high: number; lowAt: number; highAt: number; days: number }
  reality: {
    sampled: number
    inLoss: number
    inProfit?: number
    aboutEven?: number
    botsExcluded?: number
    catchLabel?: string
    over2x: number
    over10x: number
    fullCatch?: number
    medianMultiple: number | null
    bestMultiple: number | null
    buyersSince: string | null
  }
  verdict: 'rare' | 'uncommon' | 'common' | 'quiet' | 'unclear'
  line: string
  source: string
}

export type WalletResult = {
  wallet: string
  spentUsd: number
  pnlUsd: number
  multiple: number | null
  avgBuy: number
  avgSell: number
  buys: number
  sells: number
}

// Never spin forever: give up after 45 seconds with a clear message.
async function fetchWithTimeout(url: string, init?: RequestInit, ms = 45000): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } catch (e) {
    if (controller.signal.aborted) throw new Error('The network is slow and the check timed out. Try again.')
    throw new Error('Could not reach the Reality Check server. Check your connection and try again.')
  } finally {
    clearTimeout(timer)
  }
}

async function readJson(r: Response) {
  const body = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(body?.error || `Request failed (${r.status})`)
  return body
}

export async function checkToken(token: string): Promise<CheckResult> {
  return readJson(await fetchWithTimeout(`${API_URL}/api/check?token=${encodeURIComponent(token)}`))
}

export async function verifyWallet(input: {
  wallet: string
  token: string
  message: string
  signed: string
}): Promise<{ verified: boolean; result: WalletResult | null }> {
  return readJson(
    await fetchWithTimeout(`${API_URL}/api/verify`, {
      body: JSON.stringify(input),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    }),
  )
}

// Pull a Solana token address out of anything pasted: a bare address,
// a Rick bot or BasedBot message, or a DEX/Solscan link.
export function findTokenAddress(text: string): string | null {
  const matches = text.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/g) || []
  const pumpish = matches.find((m) => /pump$|bonk$/i.test(m))
  return pumpish ?? matches[0] ?? null
}

export function fmtX(m: number | null | undefined) {
  if (m === null || m === undefined || !isFinite(m)) return '–'
  return m >= 100 ? `${Math.round(m)}x` : `${m.toFixed(1)}x`
}

export function fmtUsd(n: number) {
  const sign = n < 0 ? '−' : '+'
  const a = Math.abs(n)
  return `${sign}$${a >= 1000 ? Math.round(a).toLocaleString('en-US') : a.toFixed(2)}`
}

export type BoardCoin = {
  token: string
  symbol: string
  change24h: number | null
  buyers: number
  inLossPct: number | null
  inProfitPct?: number | null
  medianMultiple: number | null
}

export async function fetchBoard(): Promise<{ updated: string; coins: BoardCoin[] }> {
  return readJson(await fetchWithTimeout(`${API_URL}/api/board`))
}

export type MyRecord = {
  coins: number
  won: number
  lost: number
  aboutEven: number
  wipedOut: number
  spentUsd: number
  netUsd: number
  best: { symbol: string; multiple: number; pnlUsd: number } | null
  worst: { symbol: string; multiple: number; pnlUsd: number } | null
}

export async function fetchMyRecord(input: {
  wallet: string
  message: string
  signed: string
}): Promise<{ verified: boolean; record: MyRecord; line: string }> {
  return readJson(
    await fetchWithTimeout(`${API_URL}/api/me`, {
      body: JSON.stringify(input),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    }),
  )
}
