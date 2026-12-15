// Checks the README's claims against the live Reality Check server.
// Run: node tools/check-live.mjs   (Node 18 or newer, no install needed)

const BASE = process.env.API_URL || 'https://realitycheck-api.vercel.app';
const SAMPLE_TOKEN = '2s9ycNwMgVCB4SWtXmTu14w1ospd88MVYZdHLVEHLdVC';

let passed = 0, failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log(`PASS  ${name}`); }
  else { failed++; console.log(`FAIL  ${name} ${detail}`); }
}

async function get(path) {
  const r = await fetch(BASE + path);
  return { status: r.status, body: await r.json().catch(() => null) };
}

const board = await get('/api/board');
check('board responds', board.status === 200, `(HTTP ${board.status})`);
check('board lists trending coins', Array.isArray(board.body?.coins) && board.body.coins.length > 0);
check('board is attributed to CoinGecko', board.body?.source === 'Data provided by CoinGecko');

const token = board.body?.coins?.[0]?.token || SAMPLE_TOKEN;
const c = await get(`/api/check?token=${token}`);
check(`check responds for ${token.slice(0, 6)}…`, c.status === 200, `(HTTP ${c.status})`);
const r = c.body?.reality;
check('check has a hype multiple', typeof c.body?.hype?.multiple === 'number');
check('check lists the wallets behind its numbers', Array.isArray(r?.wallets));
check('every listed wallet says where its number came from', (r?.wallets || []).every((w) => /CoinGecko wallet PnL|pool trades/.test(w.source)));
check('profit, loss and about-even add up to the sample', r && r.inProfit + r.inLoss + r.aboutEven === r.sampled);
check('bots left out are counted', typeof r?.botsExcluded === 'number');
check('check is attributed to CoinGecko', c.body?.source === 'Data provided by CoinGecko');

const bad = await get('/api/check?token=not-an-address');
check('a bad address is refused cleanly', bad.status === 400 && typeof bad.body?.error === 'string');

const forged = await fetch(BASE + '/api/me', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    wallet: '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1',
    message: `Reality Check: I own 5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1 and want my record at ${new Date().toISOString()}`,
    signed: Buffer.alloc(64).toString('base64'),
  }),
});
check('a forged signature is rejected', forged.status === 401);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
