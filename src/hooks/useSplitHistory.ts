import { useCallback, useEffect, useState } from 'react'

export type ItemStatus = 'queued' | 'sending' | 'confirmed' | 'failed'
export type SplitStatus = 'in_progress' | 'completed' | 'partial' | 'failed'

export interface SplitItem {
  address: string
  /** Raw USDC amount (smallest units) as a decimal string. */
  amount: string
  status: ItemStatus
  txHash?: string
  error?: string
}

export interface SplitRecord {
  id: string
  createdAt: number
  chainId: number
  total: string
  items: SplitItem[]
  status: SplitStatus
  /** Set when the split was paid through the splitter contract (one transaction for all recipients). */
  splitter?: string
  /** Current step of a contract split while it runs. */
  phase?: 'approving' | 'splitting'
}

const MAX_RECORDS = 30
const keyFor = (address: string) => `usdc-split:history:v1:${address.toLowerCase()}`

export function deriveStatus(items: SplitItem[], running: boolean): SplitStatus {
  if (running) return 'in_progress'
  const confirmed = items.filter((i) => i.status === 'confirmed').length
  if (confirmed === items.length) return 'completed'
  return confirmed > 0 ? 'partial' : 'failed'
}

/** A record left "in progress" by a closed tab cannot still be running: settle it. */
function settle(record: SplitRecord): SplitRecord {
  if (record.status !== 'in_progress') return record
  const items = record.items.map((i): SplitItem =>
    i.status === 'sending' || i.status === 'queued'
      ? { ...i, status: 'failed', error: i.error ?? 'Interrupted before confirmation' }
      : i,
  )
  return { ...record, items, status: deriveStatus(items, false), phase: undefined }
}

function load(address: string): { records: SplitRecord[]; error: boolean } {
  try {
    const raw = localStorage.getItem(keyFor(address))
    if (!raw) return { records: [], error: false }
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return { records: [], error: true }
    return { records: (parsed as SplitRecord[]).map(settle), error: false }
  } catch {
    return { records: [], error: true }
  }
}

interface State {
  owner: string | undefined
  records: SplitRecord[]
  loadError: boolean
}

export function useSplitHistory(address: string | undefined) {
  const [state, setState] = useState<State>({ owner: undefined, records: [], loadError: false })

  // Reload when the connected wallet changes (adjusting state during render, not in an effect).
  if (state.owner !== address) {
    const next = address ? load(address) : { records: [], error: false }
    setState({ owner: address, records: next.records, loadError: next.error })
  }

  const { owner, records } = state

  useEffect(() => {
    if (!owner) return
    try {
      localStorage.setItem(keyFor(owner), JSON.stringify(records.slice(0, MAX_RECORDS)))
    } catch {
      // Storage may be full or blocked; history is a convenience, so fail quietly.
    }
  }, [records, owner])

  const add = useCallback((record: SplitRecord) => {
    setState((prev) => ({ ...prev, records: [record, ...prev.records] }))
  }, [])

  const update = useCallback((id: string, fn: (r: SplitRecord) => SplitRecord) => {
    setState((prev) => ({ ...prev, records: prev.records.map((r) => (r.id === id ? fn(r) : r)) }))
  }, [])

  const clear = useCallback(() => setState((prev) => ({ ...prev, records: [] })), [])

  return { records, loaded: Boolean(address) && owner === address, loadError: state.loadError, add, update, clear }
}
