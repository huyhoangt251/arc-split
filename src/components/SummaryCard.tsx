import { ConnectKitButton } from 'connectkit'
import { AlertCircle, CheckCircle2, Loader2, Receipt } from 'lucide-react'
import { SPLITTER_ADDRESS } from '@/lib/splitter'
import type { Amount } from '@/onchain-money'
import { fmt, shortAddress, type Computation, type RecipientInput, type SplitMode } from '@/lib/split'

interface Props {
  mode: SplitMode
  computation: Computation
  recipients: RecipientInput[]
  connected: boolean
  wrongChain: boolean
  switching: boolean
  balance: Amount | undefined
  onSwitch: () => void
  onPay: () => void
}

export function SummaryCard({ mode, computation, recipients, connected, wrongChain, switching, balance, onSwitch, onPay }: Props) {
  const { total, rows, allocationOk, allocationMessage, allocated, ready } = computation
  const insufficient = ready && total && balance ? balance.lt(total) : false
  const hasAnyShare = rows.some((r) => r.share)

  let hint: string | null = null
  if (!total) hint = 'Enter a total amount to begin.'
  else if (recipients.length === 0) hint = 'Add at least one recipient.'
  else if (!allocationOk) hint = allocationMessage ?? 'Finish assigning shares.'
  else if (!ready) hint = 'Complete every recipient address and share.'
  else if (insufficient && balance) hint = `Balance is ${fmt(balance)} USDC, which is less than the total.`

  const allocationLabel = mode === 'percent' ? `${allocated} of 100%` : total ? `${allocated} of ${fmt(total)} USDC` : allocated

  return (
    <section className="card rounded-3xl p-5 sm:p-6" aria-labelledby="summary-title">
      <div className="flex items-center justify-between">
        <h2 id="summary-title" className="display text-lg font-semibold">
          Who gets what
        </h2>
        <span
          className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums"
          style={{ color: allocationOk ? 'var(--success)' : 'var(--muted)' }}
        >
          {allocationOk && <CheckCircle2 className="size-3.5" aria-hidden />}
          {allocationLabel}
        </span>
      </div>

      {!hasAnyShare ? (
        <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl px-4 py-8 text-center" style={{ background: 'var(--surface-muted)' }}>
          <Receipt className="size-6" style={{ color: 'var(--subtle)' }} aria-hidden />
          <p className="text-sm font-semibold">Nothing to show yet</p>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>
            Enter a total and shares to preview each payout.
          </p>
        </div>
      ) : (
        <ul className="mt-4 divide-y" style={{ borderColor: 'var(--border)' }}>
          {rows.map((row, i) => (
            <li key={row.id} className="flex items-center justify-between gap-3 py-3 first:pt-0" style={{ borderColor: 'var(--border)' }}>
              <div className="min-w-0">
                <p className="mono truncate text-[13px]" title={recipients[i]?.address}>
                  {row.recipient ? shortAddress(row.recipient) : `Recipient ${i + 1}`}
                </p>
                {row.shareBps !== null && (
                  <p className="text-xs tabular-nums" style={{ color: 'var(--subtle)' }}>
                    {(row.shareBps / 100).toFixed(2)}% of total
                  </p>
                )}
              </div>
              <p className="display shrink-0 text-base font-semibold tabular-nums">
                {row.share ? fmt(row.share) : '—'} <span className="text-xs font-medium" style={{ color: 'var(--subtle)' }}>USDC</span>
              </p>
            </li>
          ))}
        </ul>
      )}

      {total && (
        <div className="mt-3 flex items-center justify-between border-t pt-3 text-sm" style={{ borderColor: 'var(--border)' }}>
          <span style={{ color: 'var(--muted)' }}>You send</span>
          <span className="display font-semibold tabular-nums">{fmt(total)} USDC</span>
        </div>
      )}

      {hint && (
        <p
          className="mt-4 flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs"
          style={{ background: insufficient ? 'rgba(186,43,76,0.08)' : 'var(--surface-muted)', color: insufficient ? 'var(--danger)' : 'var(--muted)' }}
        >
          <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>{hint}</span>
        </p>
      )}

      <div className="mt-4">
        {!connected ? (
          <ConnectKitButton.Custom>
            {({ show, isConnecting }) => (
              <button type="button" className="btn-primary" onClick={show} disabled={isConnecting}>
                {isConnecting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" /> Connecting…
                  </>
                ) : (
                  'Connect wallet'
                )}
              </button>
            )}
          </ConnectKitButton.Custom>
        ) : wrongChain ? (
          <button type="button" className="btn-primary" onClick={onSwitch} disabled={switching}>
            {switching ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Switching…
              </>
            ) : (
              'Switch to Arc Testnet'
            )}
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={onPay} disabled={!ready || insufficient}>
            {ready && total ? `Split ${fmt(total)} USDC` : 'Split payment'}
          </button>
        )}
      </div>
      <p className="mt-3 text-center text-[11px]" style={{ color: 'var(--subtle)' }}>
        {SPLITTER_ADDRESS
          ? 'Everyone is paid in one transaction. The first time, your wallet also asks you to approve USDC for the split.'
          : 'Each recipient is paid with a separate transfer, so your wallet asks you to confirm once per person.'}
      </p>
    </section>
  )
}
