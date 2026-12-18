import { useCallback, useEffect, useRef, useState } from 'react'
import { erc20Abi, type Address } from 'viem'
import { useAccount, usePublicClient, useWriteContract } from 'wagmi'
import { getUsdc } from '@/onchain-facts'
import { CHAIN_ID } from '@/lib/split'
import { SPLITTER_ADDRESS, splitterAbi } from '@/lib/splitter'
import { deriveStatus, type SplitItem, type SplitRecord, type useSplitHistory } from './useSplitHistory'

type History = ReturnType<typeof useSplitHistory>

export interface PayoutLine {
  address: Address
  raw: bigint
}

export function parseTxError(error: unknown, viaContract = false): { cancelled: boolean; message: string } {
  const e = error as { code?: number; shortMessage?: string; message?: string } | undefined
  const text = `${e?.shortMessage ?? ''} ${e?.message ?? ''}`.toLowerCase()
  if (e?.code === 4001 || text.includes('user rejected') || text.includes('user denied')) {
    return { cancelled: true, message: 'Cancelled in wallet' }
  }
  if (text.includes('insufficient funds') || text.includes('exceeds balance')) {
    return { cancelled: false, message: 'Insufficient USDC balance for this transfer' }
  }
  if (text.includes('reverted')) {
    return {
      cancelled: false,
      message: viaContract
        ? 'The split was rejected and nothing was sent. A recipient may be restricted from receiving USDC.'
        : 'Transfer was rejected by the network',
    }
  }
  if (text.includes('network') || text.includes('timeout') || text.includes('fetch')) {
    return { cancelled: false, message: 'Network issue. Check your connection and retry' }
  }
  return { cancelled: false, message: viaContract ? 'The split failed. Please try again' : 'Transfer failed. Please try again' }
}

/**
 * Pays a split from the connected wallet. With a deployed splitter contract every recipient
 * is paid in one transaction (after a one-time USDC approval when needed). Without one, each
 * recipient gets its own transfer. Every change is persisted so a stopped run can be resumed.
 */
export function useSplitRunner(history: History) {
  const { address: payer } = useAccount()
  const { writeContractAsync } = useWriteContract()
  const publicClient = usePublicClient({ chainId: CHAIN_ID })
  const [runningId, setRunningId] = useState<string | null>(null)
  const runningRef = useRef(false)
  const { add, update } = history

  useEffect(() => {
    if (!runningId) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [runningId])

  const finish = useCallback(
    (id: string) => {
      update(id, (r) => ({ ...r, phase: undefined, status: deriveStatus(r.items, false) }))
      runningRef.current = false
      setRunningId(null)
    },
    [update],
  )

  /** One transaction for everyone through the splitter contract. */
  const processViaContract = useCallback(
    async (id: string, items: SplitItem[], splitter: Address) => {
      const usdc = getUsdc(CHAIN_ID)
      if (!usdc || !publicClient || !payer) return finish(id)
      const token = usdc.address as Address
      const pending = items.filter((i) => i.status !== 'confirmed')
      const total = pending.reduce((sum, i) => sum + BigInt(i.amount), 0n)
      const setAll = (p: Partial<SplitItem>) =>
        update(id, (r) => ({ ...r, items: r.items.map((it) => (it.status === 'confirmed' ? it : { ...it, ...p })) }))

      try {
        update(id, (r) => ({ ...r, phase: 'approving' }))
        const owner = (await publicClient.readContract({
          address: token,
          abi: erc20Abi,
          functionName: 'allowance',
          args: [payer, splitter],
        }))
        if (owner < total) {
          const approveHash = await writeContractAsync({
            address: token,
            abi: erc20Abi,
            functionName: 'approve',
            args: [splitter, total],
            chainId: CHAIN_ID,
          })
          const approval = await publicClient.waitForTransactionReceipt({ hash: approveHash })
          if (approval.status !== 'success') throw new Error('reverted')
        }

        update(id, (r) => ({ ...r, phase: 'splitting' }))
        setAll({ status: 'sending', error: undefined })
        const hash = await writeContractAsync({
          address: splitter,
          abi: splitterAbi,
          functionName: 'split',
          args: [pending.map((i) => i.address as Address), pending.map((i) => BigInt(i.amount))],
          chainId: CHAIN_ID,
        })
        setAll({ txHash: hash })
        const receipt = await publicClient.waitForTransactionReceipt({ hash })
        if (receipt.status !== 'success') throw new Error('reverted')
        setAll({ status: 'confirmed' })
      } catch (err) {
        const { message } = parseTxError(err, true)
        setAll({ status: 'failed', error: message })
      }
      finish(id)
    },
    [publicClient, payer, update, writeContractAsync, finish],
  )

  /** Fallback: one transfer per recipient, one after another. */
  const processViaTransfers = useCallback(
    async (id: string, items: SplitItem[]) => {
      const usdc = getUsdc(CHAIN_ID)
      if (!usdc || !publicClient) return finish(id)
      const patch = (index: number, p: Partial<SplitItem>) =>
        update(id, (r) => ({ ...r, items: r.items.map((it, i) => (i === index ? { ...it, ...p } : it)) }))

      let working = items
      for (let i = 0; i < working.length; i++) {
        if (working[i].status === 'confirmed') continue
        patch(i, { status: 'sending', error: undefined, txHash: undefined })
        try {
          const hash = await writeContractAsync({
            address: usdc.address as Address,
            abi: erc20Abi,
            functionName: 'transfer',
            args: [working[i].address as Address, BigInt(working[i].amount)],
            chainId: CHAIN_ID,
          })
          patch(i, { txHash: hash })
          const receipt = await publicClient.waitForTransactionReceipt({ hash })
          if (receipt.status !== 'success') throw new Error('reverted')
          patch(i, { status: 'confirmed' })
          working = working.map((it, idx) => (idx === i ? { ...it, status: 'confirmed' } : it))
        } catch (err) {
          const { message } = parseTxError(err)
          patch(i, { status: 'failed', error: message })
          working = working.map((it, idx) => (idx === i ? { ...it, status: 'failed', error: message } : it))
          // Stop at the first failure so the user decides whether to continue.
          for (let j = i + 1; j < working.length; j++) {
            if (working[j].status !== 'confirmed') patch(j, { status: 'queued' })
          }
          break
        }
      }
      finish(id)
    },
    [publicClient, update, writeContractAsync, finish],
  )

  const run = useCallback(
    (record: Pick<SplitRecord, 'id' | 'splitter'>, items: SplitItem[]) => {
      runningRef.current = true
      setRunningId(record.id)
      if (record.splitter) void processViaContract(record.id, items, record.splitter as Address)
      else void processViaTransfers(record.id, items)
    },
    [processViaContract, processViaTransfers],
  )

  const start = useCallback(
    (lines: PayoutLine[], total: bigint): string | null => {
      if (runningRef.current) return null
      const items: SplitItem[] = lines.map((l) => ({
        address: l.address,
        amount: l.raw.toString(),
        status: 'queued',
      }))
      const record: SplitRecord = {
        id: `s${Date.now().toString(36)}`,
        createdAt: Date.now(),
        chainId: CHAIN_ID,
        total: total.toString(),
        items,
        status: 'in_progress',
        splitter: SPLITTER_ADDRESS ?? undefined,
      }
      add(record)
      run(record, items)
      return record.id
    },
    [add, run],
  )

  const resume = useCallback(
    (record: SplitRecord) => {
      if (runningRef.current) return
      const items = record.items.map((it): SplitItem =>
        it.status === 'confirmed' ? it : { ...it, status: 'queued', error: undefined, txHash: undefined },
      )
      update(record.id, (r) => ({ ...r, items, status: 'in_progress' }))
      run(record, items)
    },
    [run, update],
  )

  return { start, resume, runningId }
}
