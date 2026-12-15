import { getBase64Decoder } from '@solana/kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native'

import {
  type BoardCoin,
  type CheckResult,
  type WalletResult,
  checkToken,
  fetchBoard,
  fetchMyRecord,
  type MyRecord,
  findTokenAddress,
  fmtUsd,
  fmtX,
  verifyWallet,
} from '@/features/check/check-api'
import { goHome, onGoHome } from '@/features/check/go-home'

const C = {
  bg: '#0E0F11',
  surface: '#17191D',
  inset: '#0E0F11',
  border: '#2A2D33',
  track: '#24272C',
  even: '#4A4E55',
  text: '#EDEEF0',
  muted: '#8B8F97',
  faint: '#6B7078',
  mint: '#5DCAA5',
  coral: '#F09595',
  amber: '#FAC775',
}

const VERDICT = {
  rare: { label: 'Almost nobody caught it', color: C.coral, band: '#3A1F1F', sub: '#D9A3A3' },
  uncommon: { label: 'Few caught it', color: C.amber, band: '#3A311C', sub: '#D9C08F' },
  common: { label: 'Many caught it', color: C.mint, band: '#173A30', sub: '#9FD6C2' },
  quiet: { label: 'Gone quiet', color: C.amber, band: '#3A311C', sub: '#D9C08F' },
  unclear: { label: 'Not enough data', color: C.muted, band: C.track, sub: C.muted },
}

// Profit / about even / loss as one bar.
function SplitBar({ even, height = 10, loss, profit }: { even: number; height?: number; loss: number; profit: number }) {
  const total = profit + even + loss
  if (!total) return <View style={[s.track, { height }]} />
  return (
    <View style={[s.track, { height }]}>
      {profit ? <View style={{ backgroundColor: C.mint, flex: profit }} /> : null}
      {even ? <View style={{ backgroundColor: C.even, flex: even }} /> : null}
      {loss ? <View style={{ backgroundColor: C.coral, flex: loss }} /> : null}
    </View>
  )
}

export function CheckFeature() {
  const wallet = useMobileWallet()
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<CheckResult | null>(null)
  const [proof, setProof] = useState<{ result: WalletResult | null } | null>(null)
  const [proving, setProving] = useState(false)
  const [board, setBoard] = useState<BoardCoin[] | null>(null)
  const [mine, setMine] = useState<{ record: MyRecord; line: string } | null>(null)
  const [mineLoading, setMineLoading] = useState(false)

  const scrollRef = useRef<{ scrollTo: (o: { animated?: boolean; y?: number }) => void } | null>(null)

  function loadBoard() {
    fetchBoard()
      .then((b) => setBoard(b.coins))
      .catch(() => setBoard([]))
  }

  useEffect(loadBoard, [])

  // Logo tap: back to the home state, scrolled to the top.
  useEffect(
    () =>
      onGoHome(() => {
        setData(null)
        setProof(null)
        setError(null)
        setInput('')
        scrollRef.current?.scrollTo({ animated: true, y: 0 })
        setBoard((b) => {
          if (b && b.length === 0) loadBoard()
          return b
        })
      }),
    [],
  )

  async function onCheck(fromBoard?: string) {
    setError(null)
    setData(null)
    setProof(null)
    if (fromBoard) setInput(fromBoard)
    const token = fromBoard ?? findTokenAddress(input.trim())
    if (!token) {
      setError('Paste a Solana token address, or a bot message or link that contains one.')
      return
    }
    setLoading(true)
    try {
      setData(await checkToken(token))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  async function onProve() {
    if (!data || !wallet.account) return
    setError(null)
    setProving(true)
    try {
      const address = String(wallet.account.address)
      const message = `Reality Check: I own ${address} and want my result on ${data.token} at ${new Date().toISOString()}`
      const signedBytes = await wallet.signMessages(new TextEncoder().encode(message))
      const signed = getBase64Decoder().decode(signedBytes)
      const r = await verifyWallet({ message, signed, token: data.token, wallet: address })
      setProof({ result: r.result })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setProving(false)
    }
  }

  async function onMyRecord() {
    if (!wallet.account) return
    setError(null)
    setMineLoading(true)
    try {
      const address = String(wallet.account.address)
      const message = `Reality Check: I own ${address} and want my record at ${new Date().toISOString()}`
      const signedBytes = await wallet.signMessages(new TextEncoder().encode(message))
      const signed = getBase64Decoder().decode(signedBytes)
      const r = await fetchMyRecord({ message, signed, wallet: address })
      setMine({ line: r.line, record: r.record })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setMineLoading(false)
    }
  }

  async function onShareMine() {
    if (!mine) return
    await Share.share({
      message: `My real memecoin record, verified by my own wallet signature:\n${mine.line}\nChecked with Reality Check. Data by CoinGecko`,
    })
  }

  async function onShare() {
    if (!data) return
    const v = VERDICT[data.verdict] ?? VERDICT.unclear
    const mine = proof?.result
      ? `\nVerified holder result: ${fmtX(proof.result.multiple)} (${fmtUsd(proof.result.pnlUsd)}), signed by wallet owner.`
      : ''
    await Share.share({
      message: `Reality Check on $${data.symbol}: ${v.label}\n${data.line}${mine}\nData by CoinGecko`,
    })
  }

  const v = data ? (VERDICT[data.verdict] ?? VERDICT.unclear) : null
  const r = data?.reality
  const profit = r?.inProfit ?? 0
  const even = r?.aboutEven ?? 0
  const loss = r?.inLoss ?? 0
  const caught = r?.fullCatch ?? 0

  return (
    <ScrollView ref={scrollRef as never} style={s.page} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      {!data ? (
        <>
          <Text style={s.h1}>Someone flexed a coin?</Text>
          <Text style={s.sub}>See if real buyers actually caught it. Paste a token address, or the whole bot message.</Text>
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            multiline
            onChangeText={setInput}
            placeholder="Paste address or bot message"
            placeholderTextColor={C.faint}
            style={s.input}
            value={input}
          />
          <Pressable disabled={loading} onPress={() => onCheck()} style={({ pressed }) => [s.primary, pressed && s.pressed]}>
            {loading ? <ActivityIndicator color={C.bg} /> : <Text style={s.primaryText}>Check the flex</Text>}
          </Pressable>
          {loading ? <Text style={s.hint}>Checking real buyers' wallets. Up to 20 seconds.</Text> : null}
        </>
      ) : null}
      {error ? <Text style={s.error}>{error}</Text> : null}

      {!data && !loading ? (
        <View style={s.section}>
          <View style={s.sectionHead}>
            <Text style={s.h2}>Today's flexes</Text>
            <Text style={s.tag}>live · CoinGecko</Text>
          </View>
          {board === null ? <ActivityIndicator color={C.muted} style={{ marginTop: 12 }} /> : null}
          {board && board.length === 0 ? (
            <Text style={s.hint}>Couldn't load today's coins. Tap the logo to try again, or paste a token above.</Text>
          ) : null}
          {(board ?? []).map((c) => {
            const lossPct = c.inLossPct ?? 0
            const profitPct = c.inProfitPct ?? (c.inLossPct === null ? 0 : 100 - lossPct)
            const up = (c.change24h ?? 0) >= 0
            return (
              <Pressable key={c.token} onPress={() => onCheck(c.token)} style={({ pressed }) => [s.row, pressed && s.pressed]}>
                <View style={s.rowTop}>
                  <Text style={s.rowSym}>${c.symbol}</Text>
                  <Text style={[s.rowChange, { color: up ? C.mint : C.coral }]}>
                    {c.change24h === null ? '–' : `${up ? '+' : '−'}${Math.abs(Math.round(c.change24h))}%`}
                  </Text>
                </View>
                {c.inLossPct === null ? null : (
                  <SplitBar even={Math.max(0, 100 - profitPct - lossPct)} height={4} loss={lossPct} profit={profitPct} />
                )}
                <Text style={s.rowNote}>
                  {c.inLossPct === null ? 'No recent buyers yet' : `${lossPct}% of ${c.buyers} recent buyers in loss`}
                </Text>
              </Pressable>
            )
          })}
        </View>
      ) : null}

      {data && v && r ? (
        <>
          <Pressable hitSlop={10} onPress={goHome} style={s.back}>
            <Text style={s.backText}>←  ${data.symbol}</Text>
          </Pressable>

          <View style={s.card}>
            <View style={[s.band, { backgroundColor: v.band }]}>
              <Text style={[s.bandTitle, { color: v.color }]}>{v.label}</Text>
              <Text style={[s.bandSub, { color: v.sub }]}>
                {data.verdict === 'quiet' || data.verdict === 'unclear'
                  ? data.line
                  : `${caught} of ${r.sampled} buyers made ${r.catchLabel ?? '2x'} or more`}
              </Text>
            </View>

            <View style={s.cardBody}>
              <View style={s.compare}>
                <View>
                  <Text style={s.label}>The coin moved</Text>
                  <Text style={s.hero}>{fmtX(data.hype.multiple)}</Text>
                </View>
                <Text style={s.arrow}>→</Text>
                <View>
                  <Text style={s.label}>Typical buyer</Text>
                  <Text style={[s.hero, { color: (r.medianMultiple ?? 1) >= 1 ? C.mint : C.coral }]}>{fmtX(r.medianMultiple)}</Text>
                </View>
              </View>

              {r.sampled ? (
                <>
                  <Text style={s.label}>{r.sampled} real buyers</Text>
                  <SplitBar even={even} loss={loss} profit={profit} />
                  <View style={s.legend}>
                    <Text style={[s.legendText, { color: C.mint }]}>{profit} profit</Text>
                    <Text style={[s.legendText, { color: C.muted }]}>{even} even</Text>
                    <Text style={[s.legendText, { color: C.coral }]}>{loss} loss</Text>
                  </View>
                  <View style={s.tiles}>
                    <Tile color={C.mint} label="Best buyer" value={fmtX(r.bestMultiple)} />
                    <Tile label="Bots left out" value={String(r.botsExcluded ?? 0)} />
                  </View>
                </>
              ) : null}

              {proof ? (
                <View style={s.proof}>
                  <Text style={s.proofTitle}>Verified: wallet owner signed</Text>
                  <Text style={s.proofText}>
                    {proof.result
                      ? `Your real result on $${data.symbol}: ${fmtX(proof.result.multiple)} (${fmtUsd(proof.result.pnlUsd)}).`
                      : `This wallet has never traded $${data.symbol}.`}
                  </Text>
                </View>
              ) : null}

              <View style={s.foot}>
                <Text style={s.footText}>
                  {r.buyersSince ? `Recent buyers since ${new Date(r.buyersSince).toUTCString().slice(17, 22)} UTC` : ' '}
                </Text>
                <Text style={s.footText}>Data by CoinGecko</Text>
              </View>
            </View>
          </View>

          <View style={s.actions}>
            <Pressable onPress={onShare} style={({ pressed }) => [s.ghost, pressed && s.pressed]}>
              <Text style={s.ghostText}>Share</Text>
            </Pressable>
            <Pressable
              disabled={proving}
              onPress={() => (wallet.account ? onProve() : wallet.connect().catch(() => undefined))}
              style={({ pressed }) => [s.primary, s.flex, pressed && s.pressed]}
            >
              {proving ? (
                <ActivityIndicator color={C.bg} />
              ) : (
                <Text style={s.primaryText}>{wallet.account ? 'Prove it' : 'Connect to prove it'}</Text>
              )}
            </Pressable>
          </View>
          <Text style={s.hint}>Flexed this coin? Sign with your wallet to show your real result. No transaction, no fee.</Text>
        </>
      ) : null}

      {!data ? (
        <View style={s.section}>
          <Text style={s.h2}>Your reality</Text>
          <Text style={s.sub}>Everyone posts their wins. See your real numbers, losses included. You sign a message to prove it's your wallet. No transaction, no fee.</Text>
          <Pressable
            disabled={mineLoading}
            onPress={() => (wallet.account ? onMyRecord() : wallet.connect().catch(() => undefined))}
            style={({ pressed }) => [s.primary, pressed && s.pressed]}
          >
            {mineLoading ? (
              <ActivityIndicator color={C.bg} />
            ) : (
              <Text style={s.primaryText}>{wallet.account ? 'Sign and show my record' : 'Connect wallet'}</Text>
            )}
          </Pressable>

          {mine ? (
            <View style={s.card}>
              <View style={s.cardBody}>
                <View style={s.sectionHead}>
                  <Text style={s.cardTitle}>Your reality</Text>
                  <Text style={[s.tag, { color: C.mint }]}>Verified by signature</Text>
                </View>
                {mine.record.coins ? (
                  <>
                    <Text style={s.label}>Net result on {mine.record.coins} coins</Text>
                    <Text style={[s.hero, { color: mine.record.netUsd >= 0 ? C.mint : C.coral }]}>{fmtUsd(mine.record.netUsd)}</Text>
                    <SplitBar even={mine.record.aboutEven} loss={mine.record.lost} profit={mine.record.won} />
                    <View style={s.legend}>
                      <Text style={[s.legendText, { color: C.mint }]}>{mine.record.won} won</Text>
                      <Text style={[s.legendText, { color: C.muted }]}>{mine.record.aboutEven} even</Text>
                      <Text style={[s.legendText, { color: C.coral }]}>{mine.record.lost} lost</Text>
                    </View>
                    <View style={s.tiles}>
                      {mine.record.best ? <Tile color={C.mint} label={`Best · $${mine.record.best.symbol}`} value={fmtX(mine.record.best.multiple)} /> : null}
                      {mine.record.worst ? <Tile color={C.coral} label={`Worst · $${mine.record.worst.symbol}`} value={fmtX(mine.record.worst.multiple)} /> : null}
                    </View>
                  </>
                ) : (
                  <Text style={s.proofText}>{mine.line}</Text>
                )}
                <View style={s.foot}>
                  <Text style={s.footText}>Put in: ${Math.round(mine.record.spentUsd).toLocaleString('en-US')}</Text>
                  <Text style={s.footText}>Data by CoinGecko</Text>
                </View>
              </View>
            </View>
          ) : null}
          {mine ? (
            <Pressable onPress={onShareMine} style={({ pressed }) => [s.ghost, pressed && s.pressed]}>
              <Text style={s.ghostText}>Share my record</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  )
}

function Tile({ color, label, value }: { color?: string; label: string; value: string }) {
  return (
    <View style={s.tile}>
      <Text numberOfLines={1} style={s.label}>{label}</Text>
      <Text style={[s.tileValue, color ? { color } : null]}>{value}</Text>
    </View>
  )
}

const s = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 10 },
  arrow: { color: C.faint, fontSize: 24, paddingBottom: 4 },
  back: { alignSelf: 'flex-start', paddingVertical: 4 },
  backText: { color: C.text, fontSize: 17, fontWeight: '600' },
  band: { paddingHorizontal: 16, paddingVertical: 14 },
  bandSub: { fontSize: 13, marginTop: 2 },
  bandTitle: { fontSize: 20, fontWeight: '700' },
  card: { backgroundColor: C.surface, borderColor: C.border, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  cardBody: { gap: 8, padding: 16 },
  cardTitle: { color: C.text, fontSize: 16, fontWeight: '600' },
  compare: { alignItems: 'flex-end', flexDirection: 'row', gap: 14, marginBottom: 8 },
  content: { gap: 14, padding: 18, paddingBottom: 56 },
  error: { color: C.coral, fontSize: 14 },
  flex: { flex: 1 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  footText: { color: C.faint, fontSize: 11 },
  ghost: { alignItems: 'center', borderColor: '#3A3D44', borderRadius: 12, borderWidth: 1, flex: 1, justifyContent: 'center', paddingVertical: 13 },
  ghostText: { color: C.text, fontSize: 15, fontWeight: '500' },
  h1: { color: C.text, fontSize: 26, fontWeight: '700', letterSpacing: -0.3 },
  h2: { color: C.text, fontSize: 18, fontWeight: '600' },
  hero: { color: C.text, fontSize: 40, fontWeight: '700', letterSpacing: -0.5, lineHeight: 44 },
  hint: { color: C.faint, fontSize: 12, lineHeight: 17 },
  input: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    color: C.text,
    fontSize: 15,
    minHeight: 64,
    padding: 14,
    textAlignVertical: 'top',
  },
  label: { color: C.muted, fontSize: 12 },
  legend: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  legendText: { fontSize: 12, fontWeight: '500' },
  page: { backgroundColor: C.bg, flex: 1 },
  pressed: { opacity: 0.7 },
  primary: { alignItems: 'center', backgroundColor: C.mint, borderRadius: 12, justifyContent: 'center', paddingVertical: 14 },
  primaryText: { color: C.bg, fontSize: 16, fontWeight: '700' },
  proof: { borderColor: C.mint, borderRadius: 12, borderWidth: 1, gap: 4, marginTop: 6, padding: 12 },
  proofText: { color: C.text, fontSize: 14, lineHeight: 20 },
  proofTitle: { color: C.mint, fontSize: 13, fontWeight: '600' },
  row: { backgroundColor: C.surface, borderRadius: 12, gap: 6, paddingHorizontal: 14, paddingVertical: 12 },
  rowChange: { fontSize: 15, fontWeight: '700' },
  rowNote: { color: C.muted, fontSize: 12 },
  rowSym: { color: C.text, fontSize: 15, fontWeight: '600' },
  rowTop: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  section: { gap: 10, marginTop: 8 },
  sectionHead: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' },
  sub: { color: C.muted, fontSize: 14, lineHeight: 20 },
  tag: { color: C.faint, fontSize: 11 },
  tile: { backgroundColor: C.inset, borderRadius: 10, flexBasis: '47%', flexGrow: 1, gap: 2, padding: 10 },
  tileValue: { color: C.text, fontSize: 17, fontWeight: '700' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  track: { backgroundColor: C.track, borderRadius: 5, flexDirection: 'row', overflow: 'hidden' },
})
