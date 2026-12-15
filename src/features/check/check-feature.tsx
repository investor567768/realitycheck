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
import { onGoHome } from '@/features/check/go-home'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'

const C = {
  bg: '#141414',
  card: '#2C2C2C',
  tile: '#3A3A3A',
  text: '#EFEFEF',
  muted: '#B3B3B3',
  red: '#F09595',
  green: '#5DCAA5',
  amber: '#FAC775',
}

const VERDICT = {
  rare: { label: 'Almost nobody caught it', color: C.red, note: 'Of the real buyers checked, almost none caught this move.' },
  uncommon: { label: 'Few caught it', color: C.amber, note: 'Some real buyers caught this move. Most did not.' },
  common: { label: 'Many caught it', color: C.green, note: 'Plenty of real buyers did catch this move.' },
  quiet: { label: 'Gone quiet', color: C.amber, note: 'Nobody is trading this coin now.' },
  unclear: { label: 'Not enough data', color: C.muted, note: 'Too few recent buyers to judge yet.' },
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

  return (
    <ScrollView ref={scrollRef as never} style={s.page} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text style={s.h1}>Someone flexed a coin?</Text>
      <Text style={s.sub}>Paste the token address, or the whole bot message. See whether real buyers actually caught that move.</Text>

      <TextInput
        autoCapitalize="none"
        autoCorrect={false}
        multiline
        onChangeText={setInput}
        placeholder="Token address or bot message"
        placeholderTextColor={C.muted}
        style={s.input}
        value={input}
      />
      <Pressable disabled={loading} onPress={() => onCheck()} style={({ pressed }) => [s.button, pressed && s.pressed]}>
        {loading ? <ActivityIndicator color="#141414" /> : <Text style={s.buttonText}>Check the flex</Text>}
      </Pressable>
      {loading ? <Text style={s.muted}>Checking real buyers' wallets. This takes up to 20 seconds.</Text> : null}
      {error ? <Text style={s.error}>{error}</Text> : null}

      {!data && !loading ? (
        <View style={s.board}>
          <Text style={s.h2}>Today's flexes</Text>
          <Text style={s.sub}>Trending Solana coins right now, and how their recent buyers are really doing. Tap one to check it.</Text>
          {board === null ? <ActivityIndicator color={C.muted} style={{ marginTop: 12 }} /> : null}
          {board && board.length === 0 ? <Text style={s.muted}>Couldn't load today's coins. Pull up a token above instead.</Text> : null}
          {(board ?? []).map((c) => (
            <Pressable key={c.token} onPress={() => onCheck(c.token)} style={({ pressed }) => [s.boardRow, pressed && s.pressed]}>
              <View style={{ flex: 1 }}>
                <Text style={s.boardSym}>${c.symbol}</Text>
                <Text style={s.small}>
                  {c.inLossPct === null ? 'No recent buyers yet' : `${c.inLossPct}% of ${c.buyers} recent buyers in loss`}
                </Text>
              </View>
              <Text style={[s.boardChange, { color: (c.change24h ?? 0) >= 0 ? C.green : C.red }]}>
                {c.change24h === null ? '–' : `${c.change24h >= 0 ? '+' : ''}${Math.round(c.change24h)}%`}
              </Text>
            </Pressable>
          ))}
          {board && board.length ? <Text style={s.attrib}>24h change and trades: Data by CoinGecko</Text> : null}
        </View>
      ) : null}
      {data && v && r ? (
        <View style={s.card}>
          <View style={s.row}>
            <Text style={s.brand}>Reality Check</Text>
            <Text style={s.small}>${data.symbol}</Text>
          </View>

          <View style={[s.stamp, { borderColor: v.color }]}>
            <Text style={[s.stampText, { color: v.color }]}>{v.label}</Text>
          </View>
          <Text style={s.note}>{v.note}</Text>

          <View style={s.big}>
            <Text style={s.bigNum}>{fmtX(data.hype.multiple)}</Text>
            <Text style={s.bigLabel}>how far the coin moved{'\n'}(low to high, last {data.hype.days} days)</Text>
          </View>

          <Text style={s.line}>{data.line}</Text>

          <View style={s.tiles}>
            <Tile label="Real buyers checked" value={String(r.sampled)} />
            <Tile color={C.red} label="In loss" value={`${r.inLoss} of ${r.sampled}`} />
            <Tile label="Median result" value={fmtX(r.medianMultiple)} />
            <Tile color={C.green} label="Best result" value={fmtX(r.bestMultiple)} />
          </View>
          {r.buyersSince ? (
            <Text style={s.small}>Buyers sampled from recent trades since {new Date(r.buyersSince).toUTCString().slice(5, 22)} UTC.</Text>
          ) : null}

          {proof ? (
            <View style={s.proof}>
              <Text style={[s.proofTitle, { color: C.green }]}>Verified: wallet owner signed</Text>
              <Text style={s.line}>
                {proof.result
                  ? `Your real result on $${data.symbol}: ${fmtX(proof.result.multiple)} (${fmtUsd(proof.result.pnlUsd)}).`
                  : `This wallet has never traded $${data.symbol}.`}
              </Text>
            </View>
          ) : null}

          <Text style={s.attrib}>Data by CoinGecko</Text>
        </View>
      ) : null}

      {data ? (
        <View style={s.actions}>
          <Pressable onPress={onShare} style={({ pressed }) => [s.ghost, pressed && s.pressed]}>
            <Text style={s.ghostText}>Share to chat</Text>
          </Pressable>

          <Text style={s.h2}>Prove it</Text>
          <Text style={s.sub}>
            Flexed this coin yourself? Sign a message with your wallet to show your real result. No transaction, no fee.
          </Text>
          {wallet.account ? (
            <Pressable disabled={proving} onPress={onProve} style={({ pressed }) => [s.button, pressed && s.pressed]}>
              {proving ? <ActivityIndicator color="#141414" /> : <Text style={s.buttonText}>Sign and show my result</Text>}
            </Pressable>
          ) : (
            <WalletUiConnectButton connect={wallet.connect}>Connect wallet to prove it</WalletUiConnectButton>
          )}
        </View>
      ) : null}
      <View style={s.board}>
        <Text style={s.h2}>Your reality</Text>
        <Text style={s.sub}>
          Everyone posts their wins. Here are your real numbers, losses included, from your own wallet. You sign a message to prove it's yours. No transaction, no fee.
        </Text>
        {wallet.account ? (
          <Pressable disabled={mineLoading} onPress={onMyRecord} style={({ pressed }) => [s.button, pressed && s.pressed]}>
            {mineLoading ? <ActivityIndicator color="#141414" /> : <Text style={s.buttonText}>Sign and show my record</Text>}
          </Pressable>
        ) : (
          <WalletUiConnectButton connect={wallet.connect}>Connect wallet to see my record</WalletUiConnectButton>
        )}
        {mine ? (
          <View style={s.card}>
            <View style={s.row}>
              <Text style={s.brand}>Your reality</Text>
              <Text style={[s.small, { color: C.green }]}>Verified: wallet owner signed</Text>
            </View>
            <Text style={s.line}>{mine.line}</Text>
            {mine.record.coins ? (
              <View style={s.tiles}>
                <Tile label="Coins traded" value={String(mine.record.coins)} />
                <Tile color={mine.record.netUsd >= 0 ? C.green : C.red} label="Net result" value={fmtUsd(mine.record.netUsd)} />
                <Tile color={C.green} label="Won" value={`${mine.record.won} of ${mine.record.coins}`} />
                <Tile color={C.red} label="Lost" value={`${mine.record.lost} of ${mine.record.coins}`} />
                {mine.record.best ? <Tile color={C.green} label={`Best: $${mine.record.best.symbol}`} value={fmtX(mine.record.best.multiple)} /> : null}
                {mine.record.worst ? <Tile color={C.red} label={`Worst: $${mine.record.worst.symbol}`} value={fmtX(mine.record.worst.multiple)} /> : null}
              </View>
            ) : null}
            <Text style={s.attrib}>Data by CoinGecko</Text>
          </View>
        ) : null}
        {mine ? (
          <Pressable onPress={onShareMine} style={({ pressed }) => [s.ghost, pressed && s.pressed]}>
            <Text style={s.ghostText}>Share my record</Text>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  )
}

function Tile({ color, label, value }: { color?: string; label: string; value: string }) {
  return (
    <View style={s.tile}>
      <Text style={s.tileLabel}>{label}</Text>
      <Text style={[s.tileValue, color ? { color } : null]}>{value}</Text>
    </View>
  )
}

const s = StyleSheet.create({
  actions: { gap: 10 },
  attrib: { color: C.muted, fontSize: 11, marginTop: 12, textAlign: 'right' },
  big: { alignItems: 'center', flexDirection: 'row', gap: 10, marginTop: 14 },
  board: { gap: 8 },
  boardChange: { fontSize: 16, fontWeight: '600' },
  boardRow: { alignItems: 'center', backgroundColor: C.card, borderRadius: 12, flexDirection: 'row', padding: 12 },
  boardSym: { color: C.text, fontSize: 16, fontWeight: '600' },
  bigLabel: { color: C.muted, flex: 1, fontSize: 12 },
  bigNum: { color: C.red, fontSize: 38, fontWeight: '600' },
  brand: { color: C.text, fontSize: 15, fontWeight: '600' },
  button: { alignItems: 'center', backgroundColor: C.text, borderRadius: 12, paddingVertical: 14 },
  buttonText: { color: '#141414', fontSize: 16, fontWeight: '600' },
  card: { backgroundColor: C.card, borderRadius: 18, padding: 18 },
  content: { gap: 14, padding: 16, paddingBottom: 48 },
  error: { color: C.red, fontSize: 14 },
  ghost: { alignItems: 'center', borderColor: C.muted, borderRadius: 12, borderWidth: 1, paddingVertical: 12 },
  ghostText: { color: C.text, fontSize: 15 },
  h1: { color: C.text, fontSize: 24, fontWeight: '600' },
  h2: { color: C.text, fontSize: 18, fontWeight: '600', marginTop: 10 },
  input: {
    backgroundColor: C.card,
    borderRadius: 12,
    color: C.text,
    fontSize: 15,
    minHeight: 72,
    padding: 12,
    textAlignVertical: 'top',
  },
  line: { color: C.text, fontSize: 15, lineHeight: 22, marginTop: 12 },
  muted: { color: C.muted, fontSize: 13 },
  note: { color: C.muted, fontSize: 13, marginTop: 6 },
  page: { backgroundColor: C.bg, flex: 1 },
  pressed: { opacity: 0.7 },
  proof: { borderColor: C.green, borderRadius: 12, borderWidth: 1, marginTop: 14, padding: 12 },
  proofTitle: { fontSize: 14, fontWeight: '600' },
  row: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  small: { color: C.muted, fontSize: 11, marginTop: 8 },
  stamp: { alignSelf: 'flex-start', borderRadius: 8, borderWidth: 2, marginTop: 14, paddingHorizontal: 12, paddingVertical: 4, transform: [{ rotate: '-4deg' }] },
  stampText: { fontSize: 22, fontWeight: '700' },
  sub: { color: C.muted, fontSize: 14, lineHeight: 20 },
  tile: { backgroundColor: C.tile, borderRadius: 10, flexBasis: '47%', flexGrow: 1, padding: 10 },
  tileLabel: { color: C.muted, fontSize: 11 },
  tileValue: { color: C.text, fontSize: 17, fontWeight: '600', marginTop: 2 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
})
