# Reality Check

**Someone flexed a coin. Did they really catch that move?**

Every memecoin group has the same moment. A Rick bot or BasedBot card lands showing a coin did 27x, and somebody flexes it. The chart is real, but the flex implies something the chart can't prove: that *they* bought low and sold high. Most people who buy a coin that runs never catch the run. Seeing only the flexes, everyone else feels late and chases the next one.

Reality Check is a native Android app for Solana phones that answers with real data:

- **The hype:** how far the coin actually moved, low to high.
- **The reality:** what real recent buyers made on it, each from their own wallet's profit and loss. How many are in profit, in loss or about even, the typical (median) and best result, and how many made 2x or more. Bots and market makers are left out.
- **The verdict:** *Almost nobody caught it* (10% of buyers or fewer made 2x), *Few caught it* (30% or fewer) or *Many caught it*. A coin with no recent trades says *Gone quiet*.
- **Today's flexes:** the app opens on CoinGecko's trending Solana coins, each with how its recent buyers are really doing.
- **Your reality:** connect your wallet and sign a message to see your own memecoin record, losses included. Share it with a "Verified: wallet owner signed" badge, so nobody can say it's edited.
- **Prove it:** anyone who flexed a coin can sign to show their real result on it.
- **Copy and check:** copy a coin address in Telegram or X, open Reality Check, and a chip offers to check it in one tap.
- **Seeker verified:** signed results show the wallet's .skr name and a *Seeker verified* badge when it holds a Seeker Genesis Token.

> Built for the Long Tail hackathon (CoinGecko API x Superteam), **Seeker Mobile Apps** track. All work was built from 1 Dec 2026, starting from the official Solana Mobile `expo-kit-wallet` template.

| | |
|---|---|
| Android APK | [Download from GitHub Releases](https://github.com/investor567768/realitycheck/releases/latest) |
| Website (works without installing) | [realitycheck-api.vercel.app](https://realitycheck-api.vercel.app) |
| Demo video (77 seconds) | [Watch on YouTube](https://youtu.be/woAzciVRVH8) |
| Launch post on X | [x.com/kingChrys494](https://x.com/kingChrys494/status/2132913203021586459) |

<p>
  <img src="docs/screens/board.jpg" width="200" alt="Today's flexes board">
  <img src="docs/screens/card.jpg" width="200" alt="Verdict card for SKYNET">
  <img src="docs/screens/verified.jpg" width="200" alt="Prove it, verified by wallet signature">
  <img src="docs/screens/reality.jpg" width="200" alt="Your reality record">
</p>

## Judge it in five minutes

**1. No install, no wallet (1 minute).** These links run the real checks on live CoinGecko data:

- Today's trending coins and how their buyers are doing: [/api/board](https://realitycheck-api.vercel.app/api/board)
- A full check on a coin that moved 44x while most of its recent buyers lost money: [/api/check?token=2s9yc…](https://realitycheck-api.vercel.app/api/check?token=2s9ycNwMgVCB4SWtXmTu14w1ospd88MVYZdHLVEHLdVC)
- The same in a page: [realitycheck-api.vercel.app](https://realitycheck-api.vercel.app)

**2. Transparency (1 minute).** Every check lists the wallets behind its numbers (`reality.wallets`), with what each spent, its result and whether the number came from CoinGecko wallet PnL or the pool's own trades. Anyone can look any wallet up on Solscan or GMGN.

Or run the live check script, which tests the claims in this README against the live server:

```bash
node tools/check-live.mjs
```

**3. The app (3 minutes).** Install the APK. Phantom, Solflare or Solana Mobile's Fake Wallet all work, and a fresh wallet is fine.

1. The app opens on **Today's flexes**. Tap any coin to see its verdict card.
2. Or copy a token address (try `2s9ycNwMgVCB4SWtXmTu14w1ospd88MVYZdHLVEHLdVC`), open the app and tap the **You copied a coin** chip. Pasting a whole bot message into the box works too.
3. Scroll to **Your reality**, tap **Connect wallet**, approve, then **Sign and show my record**.
4. Below any verdict card, **Prove it** signs to show your real result on that coin.

> **Using a fresh or Fake Wallet?** It has no trades, so after signing you'll see *"Signed and verified. This wallet has no memecoin trades on Solana yet"*. That means the connect, sign and verify flow worked. A wallet you've traded memecoins with shows a full record.

**The app never sends a transaction or asks for funds.** It reads public data and asks you to sign a plain-text message, which costs nothing. No fees are paid by anyone.

## How CoinGecko API is used

CoinGecko data drives every number in the app. Every screen, shared card and API response is attributed "Data provided by CoinGecko", linked to coingecko.com, following CoinGecko's attribution guide. All calls run on the server in `server/`, so the API key never ships in the APK.

| What the app shows | CoinGecko endpoint | Code |
|---|---|---|
| Today's trending Solana coins and 24h change | `/onchain/networks/solana/trending_pools` | `server/api/board.js` |
| A token's most liquid Solana pool and live price | `/onchain/networks/solana/tokens/{address}/pools` | `server/api/check.js` |
| How far the coin moved (low to high, 30 days) | `/onchain/networks/solana/pools/{pool}/ohlcv/day` | `server/api/check.js` |
| Who actually bought recently | `/onchain/networks/solana/pools/{pool}/trades` | `server/api/check.js`, `server/api/board.js` |
| What each buyer really made on this token | `/onchain/wallets/{address}/pnl?networks=solana` (per-token `token_stats`) | `server/lib/cg.js` |
| A signer's result on one coin (Prove it) | `/onchain/wallets/{address}/pnl?networks=solana` | `server/api/verify.js` |
| A signer's whole memecoin record (Your reality) | `/onchain/wallets/{address}/pnl?networks=solana` | `server/api/me.js` |

When a wallet's PnL doesn't list the coin (heavy traders hold hundreds of tokens), its result is worked out from the pool's recent trades: what it paid, what it sold for and what it still holds at today's price (`resultFromTrades` in `server/lib/cg.js`). Each wallet in the output says which source was used.

## How Solana Mobile is used

- **Mobile Wallet Adapter:** the app connects to the user's wallet on Solana mainnet and requests message signatures through `@wallet-ui/react-native-kit` (`src/features/check/check-feature.tsx`: `onProve`, `onMyRecord`). The wallet sees the app as "Reality Check".
- **Proof of wallet ownership:** the server verifies the Ed25519 signature against the Solana address (`server/lib/sig.js`). Each message names the wallet (and the coin, for Prove it) and a timestamp, and expires after 10 minutes, so a signature can't be reused. Forged signatures are rejected.
- **Seeker Genesis Token and .skr names:** after a wallet signs, the app checks it for a Seeker Genesis Token (`@solana-mobile/skr-genesis-token`) and its primary .skr name (`@solana-mobile/skr-domain`) on mainnet (`SeekerBadge` in `src/features/check/check-feature.tsx`). Each Seeker phone gets one Genesis Token, so a *Seeker verified* record comes from a real device owner, not one of a thousand throwaway wallets. For a trust app, that's the point.
- **Solana onchain data:** every result comes from Solana pools, trades and wallet activity.
- **Why only on a phone:** flexes happen in Telegram, WhatsApp and X on your phone. Copy the coin from the chat, switch to Reality Check and it's waiting with one tap (`expo-clipboard`, read on the phone only). Then share the card back to the same chat with Android's share sheet. The wallet that proves a record lives on the same phone.

## Ready for the Solana dApp Store

| Requirement | Status |
|---|---|
| Native Android APK, release-signed (not a debug build) | ✅ EAS release build, `arm64-v8a` included |
| Unique package name | ✅ `com.chrysolite.realitycheck` |
| Works on mainnet with Mobile Wallet Adapter | ✅ |
| App name and icon | ✅ Reality Check, own icon |
| 512×512 icon and 1200×600 banner | ✅ [`docs/store/`](docs/store) |
| Public website | ✅ [realitycheck-api.vercel.app](https://realitycheck-api.vercel.app) |
| Privacy policy and terms of use | ✅ [Privacy](https://realitycheck-api.vercel.app/privacy.html), [Terms](https://realitycheck-api.vercel.app/terms.html) |
| No API keys in the APK | ✅ all CoinGecko calls go through the server |

## Honest limits

- Buyers are sampled from each pool's recent trades (the last few hundred), so cards show **recent** buyers, not launch buyers. The card says when the sample starts.
- A buyer counts as having caught the move at 2x or more. For a coin that moved less than 3x, half its move counts instead, so small movers are judged fairly.
- Up to 20 buyers are checked per coin to stay within rate limits. Wallets that spend over $250k on one coin or trade it over 500 times are treated as bots and left out; the count is returned as `botsExcluded`.
- Results within ±2% count as "about even", so new buyers aren't called winners or losers over cents.
- A check never claims what one unsigned person did. It shows what real buyers did, and anyone can prove their own result by signing.
- "Your reality" covers the tokens CoinGecko's wallet PnL returns for that wallet. SOL and dollar stablecoins are left out, since they aren't memecoin bets.

## Run it yourself

```bash
# App (Expo, from the Solana Mobile expo-kit-wallet template)
npm install
cp .env.example .env            # set EXPO_PUBLIC_API_URL to your server
npx eas-cli build -p android --profile preview

# Server (deploy to Vercel with root directory "server")
# Set COINGECKO_API_KEY in the Vercel project settings (see server/.env.example)
```

## Where to look for each judging criterion

| Criterion (organisers' words) | Where to look |
|---|---|
| Usefulness: a real problem for a specific user. Would someone use it next week? | The flex moment above. The user is anyone in a memecoin group chat, and Today's flexes changes every day |
| Coingecko data at work: the data drives the product, and it's used well | The endpoint table above. Every number on every card comes from it |
| Execution: it works end to end. Judges install the APK and run the connect and sign flow themselves | [APK](https://github.com/investor567768/realitycheck/releases/latest); Your reality and Prove it both connect and sign |
| Solana integration: meaningful use of Solana through Mobile Wallet Adapter or Seeker Connect | Wallet connect and message signing on mainnet; signatures verified in `server/lib/sig.js`; Solana onchain data |
| Design and demo: clear mobile UX and a clear 3-minute story | The verdict card, the board and the demo video |
| Does it only make sense on a phone, and does the wallet flow work when a judge installs the APK? | Copy from chat, check in one tap, share back to chat, wallet on the same phone; see "How Solana Mobile is used" |
| Bonus: Seeker-specific features and dApp Store readiness | Seeker Genesis Token badge and .skr names on signed results; see "Ready for the Solana dApp Store" |

## Credits

Started from Solana Mobile's official [`expo-kit-wallet`](https://github.com/solana-mobile/templates) template (wallet connect, signing and the Seeker Genesis Token and .skr helpers). `npx solana-mobile@latest create` kept failing on our network, so the template was taken directly from the official templates repo. Everything else (the server, the checks, signature verification and the app's screens) was built for this hackathon. Data provided by [CoinGecko](https://www.coingecko.com).
