import { isAddress, getAddress, zeroAddress, type Address } from 'viem'
import { arcTestnet } from 'viem/chains'
import { Amount, parseAmount, usdcDecimalsFor } from '@/onchain-money'

export const CHAIN_ID = arcTestnet.id
export const MAX_RECIPIENTS = 20

export type SplitMode = 'percent' | 'amount'

export interface RecipientInput {
  id: string
  address: string
  value: string
}

export interface RowState {
  id: string
  recipient: Address | null
  addressError?: string
  valueError?: string
  complete: boolean
  share: Amount | null
  /** Share of the total in basis points (1/100 of a percent). */
  shareBps: number | null
}

export interface Computation {
  total: Amount | null
  totalError?: string
  rows: RowState[]
  allocationOk: boolean
  allocationMessage?: string
  /** Allocated so far, as text: "80.00%" or "60.00 USDC". */
  allocated: string
  ready: boolean
}

let counter = 0
export const newRecipient = (): RecipientInput => ({ id: `r${Date.now().toString(36)}${counter++}`, address: '', value: '' })

/** Display an amount with at least two and at most six decimals, with thousands separators. */
export function fmt(amount: Amount): string {
  const [whole, frac = ''] = amount.toString().split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${grouped}.${frac.padEnd(2, '0')}`
}

export function fmtRaw(raw: string | bigint, chainId = CHAIN_ID): string {
  return fmt(Amount.fromRaw(BigInt(raw), usdcDecimalsFor(chainId)))
}

const fmtBps = (bps: number) => (bps / 100).toFixed(2)

export function shortAddress(addr: string): string {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`
}

/** Parse a percentage like "33.33" into basis points; throws on invalid input. */
function parsePercentBps(value: string): number {
  if (!/^\d*\.?\d*$/.test(value) || value === '' || value === '.') throw new Error('Enter a number')
  const [whole, frac = ''] = value.split('.')
  if (frac.length > 2) throw new Error('Max 2 decimals')
  const bps = Number(whole || '0') * 100 + Number(frac.padEnd(2, '0'))
  if (!Number.isFinite(bps)) throw new Error('Enter a number')
  return bps
}

export function compute(mode: SplitMode, totalInput: string, inputs: RecipientInput[], chainId = CHAIN_ID): Computation {
  const decimals = usdcDecimalsFor(chainId)

  let total: Amount | null = null
  let totalError: string | undefined
  if (totalInput.trim() !== '') {
    try {
      total = parseAmount(chainId, totalInput)
      if (!total.isPositive()) {
        total = null
        totalError = 'Enter an amount greater than zero'
      }
    } catch {
      totalError = 'Use up to 6 decimal places'
    }
  }

  const seen = new Map<string, number>()
  inputs.forEach((r) => {
    if (isAddress(r.address)) {
      const key = r.address.toLowerCase()
      seen.set(key, (seen.get(key) ?? 0) + 1)
    }
  })

  const rows: RowState[] = inputs.map((r) => {
    const row: RowState = { id: r.id, recipient: null, complete: false, share: null, shareBps: null }
    const addr = r.address.trim()
    if (addr !== '') {
      if (!isAddress(addr)) row.addressError = 'Not a valid wallet address'
      else if (addr.toLowerCase() === zeroAddress) row.addressError = 'Zero address is not allowed'
      else if ((seen.get(addr.toLowerCase()) ?? 0) > 1) row.addressError = 'Duplicate address'
      else row.recipient = getAddress(addr)
    }
    return row
  })

  let allocationOk = false
  let allocationMessage: string | undefined
  let allocated = mode === 'percent' ? '0.00%' : `${fmt(Amount.zero(decimals))} USDC`

  if (mode === 'percent') {
    let sumBps = 0
    const bpsByRow: (number | null)[] = inputs.map((r, i) => {
      if (r.value.trim() === '') return null
      try {
        const bps = parsePercentBps(r.value.trim())
        if (bps > 10000) throw new Error('Cannot exceed 100%')
        if (bps === 0) throw new Error('Must be above 0%')
        return bps
      } catch (e) {
        rows[i].valueError = e instanceof Error ? e.message : 'Invalid'
        return null
      }
    })
    bpsByRow.forEach((b) => {
      if (b !== null) sumBps += b
    })
    allocated = `${fmtBps(sumBps)}%`
    const allValid = bpsByRow.every((b) => b !== null)
    if (sumBps === 10000 && allValid) allocationOk = true
    else if (sumBps < 10000) allocationMessage = `${fmtBps(10000 - sumBps)}% still to assign`
    else allocationMessage = `Over by ${fmtBps(sumBps - 10000)}%`

    if (total && allocationOk) {
      let given = 0n
      const lastIdx = bpsByRow.length - 1
      bpsByRow.forEach((b, i) => {
        const bps = b as number
        const share = Amount.fromRaw((total.raw * BigInt(bps)) / 10000n, decimals)
        rows[i].share = share
        rows[i].shareBps = bps
        given += share.raw
        if (i === lastIdx) {
          // Any rounding dust (below one micro-USDC per person) goes to the last recipient.
          rows[i].share = Amount.fromRaw(share.raw + (total.raw - given), decimals)
        }
      })
    } else {
      bpsByRow.forEach((b, i) => {
        if (b !== null && total) {
          rows[i].share = Amount.fromRaw((total.raw * BigInt(b)) / 10000n, decimals)
          rows[i].shareBps = b
        }
      })
    }
  } else {
    let sum = Amount.zero(decimals)
    let allValid = true
    inputs.forEach((r, i) => {
      if (r.value.trim() === '') {
        allValid = false
        return
      }
      try {
        const a = parseAmount(chainId, r.value.trim())
        if (!a.isPositive()) throw new Error('Must be above 0')
        rows[i].share = a
        sum = sum.add(a)
      } catch (e) {
        allValid = false
        rows[i].valueError = e instanceof Error && e.message === 'Must be above 0' ? e.message : 'Up to 6 decimals'
      }
    })
    allocated = `${fmt(sum)} USDC`
    if (total) {
      if (sum.eq(total) && allValid) allocationOk = true
      else if (sum.lt(total)) allocationMessage = `${fmt(total.sub(sum))} USDC still to assign`
      else if (sum.gt(total)) allocationMessage = `Over by ${fmt(sum.sub(total))} USDC`
      rows.forEach((row) => {
        if (row.share) row.shareBps = Number((row.share.raw * 10000n) / total.raw)
      })
    } else {
      allocationMessage = 'Enter a total amount first'
    }
  }

  rows.forEach((row, i) => {
    row.complete = row.recipient !== null && !row.valueError && inputs[i].value.trim() !== ''
  })

  const ready =
    total !== null &&
    allocationOk &&
    inputs.length > 0 &&
    rows.every((r) => r.complete && r.share !== null && r.share.isPositive())

  return { total, totalError, rows, allocationOk, allocationMessage, allocated, ready }
}

/** Fill every row with an equal percentage that sums to exactly 100%. */
export function evenPercents(count: number): string[] {
  if (count === 0) return []
  const base = Math.floor(10000 / count)
  const extra = 10000 - base * count
  return Array.from({ length: count }, (_, i) => fmtBps(base + (i < extra ? 1 : 0)))
}

/** Convert a raw bigint share back to a decimal input string. */
export function rawToInput(raw: bigint, chainId = CHAIN_ID): string {
  return Amount.fromRaw(raw, usdcDecimalsFor(chainId)).toString()
}
