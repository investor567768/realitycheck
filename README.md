# Reality Check

**Someone flexed a coin. Did they really catch that move?**

Every memecoin group has the same moment. A Rick bot or BasedBot card lands showing a coin did 27x, and somebody flexes it. The chart is real, but the flex implies something the chart can't prove: that *they* bought low and sold high. Most people who buy a coin that runs never catch the run. Seeing only the flexes, everyone else feels late and chases the next one.

Reality Check is a native Android app for Solana phones. Paste a token address, or the whole bot message, and it answers with real data:

- **The hype:** how far the coin actually moved, low to high.
- **The reality:** what a sample of real recent buyers made on it, each from their own wallet's profit and loss: how many are in loss, the median result, the best result, and how many caught even half the move.
- **Prove it:** anyone who flexed can sign a message with their wallet. The app checks the signature, then shows that wallet's real result on the coin with a "Verified: wallet owner signed" badge. No transaction, no fee.

Then share the card straight back into the chat.

> Built for the Long Tail hackathon (CoinGecko API x Superteam), **Seeker Mobile Apps** track. All work was built from 1 Dec 2026, starting from the official Solana Mobile `expo-kit-wallet` template.

## Try it

| | |
|---|---|
| APK | _GitHub release link, added at submission_ |
| Demo video (3 min) | _link added at submission_ |
| Wallet for judges | Phantom, Solflare or Solana Mobile's Fake Wallet |

1. Install the APK and open **Reality Check**.
2. Paste a Solana token address (or a bot message containing one) and tap **Check the flex**.
3. Tap **Connect wallet to prove it**, approve in your wallet, then **Sign and show my result**.

The app never sends a transaction or asks for funds. It only reads public data and asks you to sign a plain-text message.

## How CoinGecko API is used

CoinGecko data drives every number in the app, and each result is attributed "Data by CoinGecko". All calls run on the server in `server/`, so the API key never ships in the APK.

| What the app shows | CoinGecko endpoint | Code |
|---|---|---|
| The token's most liquid Solana pool | `/onchain/networks/solana/tokens/{address}/pools` | `server/api/check.js` |
| How far the coin moved (low to high) | `/onchain/networks/solana/pools/{pool}/ohlcv/day` | `server/api/check.js` |
| Who actually bought recently | `/onchain/networks/solana/pools/{pool}/trades` | `server/api/check.js` |
| What each buyer really made on this token | `/onchain/wallets/{address}/pnl?networks=solana` (per-token `token_stats`) | `server/lib/cg.js` |
| A signed flexer's own result | `/onchain/wallets/{address}/pnl?networks=solana` | `server/api/verify.js` |

## How Solana Mobile is used

- **Mobile Wallet Adapter:** the app connects to the user's wallet and requests a message signature through `@wallet-ui/react-native-kit` (`src/features/check/check-feature.tsx`, `onProve`).
- **Proof of wallet ownership:** the server verifies the Ed25519 signature against the Solana address (`server/api/verify.js`). The message names the wallet, the token and a timestamp, and expires after 10 minutes, so a signature can't be reused.
- **Solana onchain data:** every result comes from Solana pools, trades and wallet activity.
- **Why only on a phone:** the flexes happen in Telegram, WhatsApp and X on your phone. You paste from the chat, check in seconds, and share the card back to the same chat. The wallet that proves the flex lives on the same phone.

## Honest limits

- Buyers are sampled from the pool's recent trades (up to about the last 300 trades), so the card shows *recent* buyers, not launch buyers. The card says when the sample starts.
- The app samples up to 20 wallets per check to stay within rate limits.
- A result can't say what one unsigned person did. It shows what real buyers did, and a flexer can prove their own result by signing.

## Run it yourself

```bash
# App
npm install
cp .env.example .env            # set EXPO_PUBLIC_API_URL to your server
npx eas-cli build -p android --profile preview

# Server (deploy to Vercel with root directory "server")
# Set COINGECKO_API_KEY in the Vercel project settings
```

## Where to look for each judging criterion

| Criterion (organisers' words) | Where to look |
|---|---|
| Usefulness: a real problem for a specific user | The flex moment above; the user is anyone in a memecoin group chat |
| CoinGecko data at work | Endpoint table above; every number on the card comes from it |
| Execution: works end to end, APK installs, connect and sign | APK link; `src/features/check/check-feature.tsx` |
| Solana integration via Mobile Wallet Adapter | Wallet connect and message signing; signature verified in `server/api/verify.js` |
| Design and demo | The shareable verdict card; demo video link |

## Credits

Started from Solana Mobile's official [`expo-kit-wallet`](https://github.com/solana-mobile/templates) template (wallet connect and signing). Market and wallet data by [CoinGecko](https://www.coingecko.com/en/api).
