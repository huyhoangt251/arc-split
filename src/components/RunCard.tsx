import { CheckCircle2, CircleDashed, ExternalLink, Loader2, RotateCw, XCircle } from 'lucide-react'
import { buildTxExplorerUrl } from '@/onchain-facts'
import { fmtRaw, shortAddress } from '@/lib/split'
import type { ItemStatus, SplitRecord } from '@/hooks/useSplitHistory'

interface Props {
  record: SplitRecord
  running: boolean
  onRetry: () => void
  onNew: () => void
}

function ItemIcon({ status }: { status: ItemStatus }) {
  if (status === 'confirmed') return <CheckCircle2 className="size-5" style={{ color: 'var(--success)' }} aria-label="Confirmed" />
  if (status === 'failed') return <XCircle className="size-5" style={{ color: 'var(--danger)' }} aria-label="Failed" />
  if (status === 'sending') return <Loader2 className="size-5 animate-spin" style={{ color: 'var(--accent-hover)' }} aria-label="In progress" />
  return <CircleDashed className="size-5" style={{ color: 'var(--subtle)' }} aria-label="Waiting" />
}

const ITEM_LABEL: Record<ItemStatus, string> = {
  queued: 'Waiting',
  sending: 'Confirm in your wallet, then wait for the network',
  confirmed: 'Paid',
  failed: 'Failed',
}

export function RunCard({ record, running, onRetry, onNew }: Props) {
  const done = record.items.filter((i) => i.status === 'confirmed').length
  const failed = record.items.some((i) => i.status === 'failed')
  const complete = !running && done === record.items.length
  const viaContract = Boolean(record.splitter)
  const step =
    record.phase === 'approving'
      ? 'Step 1 of 2: approve USDC for the split. Confirm in your wallet.'
      : record.phase === 'splitting'
        ? 'Step 2 of 2: send the split. Everyone is paid in one transaction.'
        : null

  return (
    <section className="card rounded-3xl p-5 sm:p-6" aria-live="polite" aria-labelledby="run-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="run-title" className="display text-lg font-semibold">
          {complete ? 'Split complete' : running ? 'Sending payments' : 'Split incomplete'}
        </h2>
        <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--muted)' }}>
          {done} of {record.items.length} paid
        </span>
      </div>

      {running && viaContract && step && (
        <p className="mt-3 text-xs" style={{ color: 'var(--muted)' }}>
          {step}
        </p>
      )}

      {complete && (
        <div className="mt-4 rounded-2xl p-4" style={{ background: 'rgba(26,128,71,0.08)' }}>
          <p className="text-sm font-semibold" style={{ color: 'var(--success)' }}>
            {fmtRaw(record.total)} USDC sent to {record.items.length} {record.items.length === 1 ? 'person' : 'people'}.
          </p>
        </div>
      )}
      {!running && failed && (
        <div className="mt-4 rounded-2xl p-4" style={{ background: 'rgba(186,43,76,0.08)' }}>
          <p className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>
            {done > 0 ? 'Some payments went through; the rest did not.' : 'No payments were sent.'}
          </p>
          <p className="mt-1 text-xs" style={{ color: 'var(--ink-2)' }}>
            {viaContract ? 'The split is all or nothing, so no one was paid. Fix the issue and retry.' : 'Paid recipients will not be paid again when you retry.'}
          </p>
        </div>
      )}

      <ul className="mt-4 space-y-2">
        {record.items.map((item, i) => (
          <li key={`${item.address}-${i}`} className="inner flex items-center gap-3 rounded-2xl p-3">
            <ItemIcon status={item.status} />
            <div className="min-w-0 flex-1">
              <p className="mono truncate text-[13px]">{shortAddress(item.address)}</p>
              <p className="truncate text-xs" style={{ color: item.status === 'failed' ? 'var(--danger)' : 'var(--subtle)' }}>
                {item.status === 'failed' && item.error ? item.error : viaContract && item.status === 'sending' ? 'Part of the single split transaction' : ITEM_LABEL[item.status]}
              </p>
            </div>
            <div className="text-right">
              <p className="display text-sm font-semibold tabular-nums">{fmtRaw(item.amount)}</p>
              {item.txHash && (
                <a
                  href={buildTxExplorerUrl(record.chainId, item.txHash)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium"
                  style={{ color: 'var(--accent-hover)' }}
                >
                  View <ExternalLink className="size-3" aria-hidden />
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>

      {!running && (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {failed && (
            <button type="button" className="btn-primary" onClick={onRetry}>
              <RotateCw className="size-4" /> Retry unpaid
            </button>
          )}
          <button type="button" className={failed ? 'btn-ghost sm:shrink-0' : 'btn-primary'} onClick={onNew}>
            {failed ? 'Start over' : 'New split'}
          </button>
        </div>
      )}
    </section>
  )
}
