import { useCallback, useMemo, useState } from 'react'
import { erc20Abi, type Address } from 'viem'
import { useAccount, useReadContract, useSwitchChain } from 'wagmi'
import { getUsdc } from '@/onchain-facts'
import { Amount, usdcDecimalsFor } from '@/onchain-money'
import {
  CHAIN_ID,
  compute,
  evenPercents,
  newRecipient,
  rawToInput,
  type RecipientInput,
  type SplitMode,
} from '@/lib/split'
import { useSplitHistory } from '@/hooks/useSplitHistory'
import { useSplitRunner } from '@/hooks/useSplitRunner'
import { Header } from '@/components/Header'
import { TotalCard } from '@/components/TotalCard'
import { RecipientsCard } from '@/components/RecipientsCard'
import { SummaryCard } from '@/components/SummaryCard'
import { RunCard } from '@/components/RunCard'
import { HistoryCard } from '@/components/HistoryCard'

export default function App() {
  const { address, isConnected, chainId } = useAccount()
  const { switchChain, isPending: switching } = useSwitchChain()

  const [mode, setMode] = useState<SplitMode>('percent')
  const [totalInput, setTotalInput] = useState('')
  const [recipients, setRecipients] = useState<RecipientInput[]>(() => [newRecipient(), newRecipient()])
  const [focusId, setFocusId] = useState<string | null>(null)

  const history = useSplitHistory(address)
  const { start, resume, runningId } = useSplitRunner(history)

  const usdc = getUsdc(CHAIN_ID)
  const { data: rawBalance, isLoading: balanceLoading } = useReadContract({
    address: usdc?.address as Address | undefined,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: CHAIN_ID,
    query: { enabled: Boolean(address && usdc), refetchInterval: 10_000 },
  })
  const balance = useMemo(
    () => (rawBalance === undefined ? undefined : Amount.fromRaw(rawBalance, usdcDecimalsFor(CHAIN_ID))),
    [rawBalance],
  )

  const computation = useMemo(() => compute(mode, totalInput, recipients), [mode, totalInput, recipients])
  const wrongChain = isConnected && chainId !== CHAIN_ID
  const focusRecord = focusId ? history.records.find((r) => r.id === focusId) : undefined
  const locked = runningId !== null

  const patchRecipient = useCallback((id: string, patch: Partial<RecipientInput>) => {
    setRecipients((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }, [])

  const changeMode = (next: SplitMode) => {
    if (next === mode) return
    setMode(next)
    setRecipients((prev) => prev.map((r) => ({ ...r, value: '' })))
  }

  const splitEvenly = () => {
    const n = recipients.length
    if (mode === 'percent') {
      const values = evenPercents(n)
      setRecipients((prev) => prev.map((r, i) => ({ ...r, value: values[i] })))
    } else if (computation.total) {
      const { quotient, remainder } = computation.total.divmod(BigInt(n))
      setRecipients((prev) =>
        prev.map((r, i) => ({ ...r, value: rawToInput(quotient.raw + (i === 0 ? remainder.raw : 0n)) })),
      )
    }
  }

  const pay = () => {
    if (!computation.ready || !computation.total) return
    const lines = computation.rows.map((row) => ({ address: row.recipient as Address, raw: (row.share as Amount).raw }))
    const id = start(lines, computation.total.raw)
    if (id) setFocusId(id)
  }

  const reset = () => {
    setFocusId(null)
    setTotalInput('')
    setRecipients([newRecipient(), newRecipient()])
  }

  return (
    <div className="min-h-dvh px-4 pb-24 pt-5 sm:px-6 sm:pt-8">
      <div className="mx-auto max-w-5xl">
        <Header />

        <main className="mt-6 grid gap-5 sm:mt-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
          <div className="space-y-5">
            <TotalCard
              value={totalInput}
              onChange={setTotalInput}
              balance={balance}
              balanceLoading={balanceLoading}
              connected={isConnected && !wrongChain}
              error={computation.totalError}
              disabled={locked}
            />
            <RecipientsCard
              mode={mode}
              onModeChange={changeMode}
              recipients={recipients}
              computation={computation}
              onChange={patchRecipient}
              onAdd={() => setRecipients((prev) => [...prev, newRecipient()])}
              onRemove={(id) => setRecipients((prev) => prev.filter((r) => r.id !== id))}
              onEven={splitEvenly}
              disabled={locked || Boolean(focusRecord)}
            />
          </div>

          <div className="space-y-5 lg:sticky lg:top-6">
            {focusRecord ? (
              <RunCard
                record={focusRecord}
                running={runningId === focusRecord.id}
                onRetry={() => resume(focusRecord)}
                onNew={reset}
              />
            ) : (
              <SummaryCard
                mode={mode}
                computation={computation}
                recipients={recipients}
                connected={isConnected}
                wrongChain={wrongChain}
                switching={switching}
                balance={balance}
                onSwitch={() => switchChain({ chainId: CHAIN_ID })}
                onPay={pay}
              />
            )}
            <HistoryCard
              records={history.records}
              loaded={history.loaded}
              loadError={history.loadError}
              connected={isConnected}
              runningId={runningId}
              onResume={(r) => {
                setFocusId(r.id)
                resume(r)
              }}
              onClear={() => {
                history.clear()
                setFocusId(null)
              }}
            />
          </div>
        </main>
      </div>
    </div>
  )
}
