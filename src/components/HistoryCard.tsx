import { useState } from 'react'
import { AlertTriangle, ChevronDown, ExternalLink, History, Loader2, RotateCw } from 'lucide-react'
import { buildTxExplorerUrl } from '@/onchain-facts'
import { fmtRaw, shortAddress } from '@/lib/split'
import type { SplitRecord, SplitStatus } from '@/hooks/useSplitHistory'

interface Props {
  records: SplitRecord[]
  loaded: boolean
  loadError: boolean
  connected: boolean
  runningId: string | null
  onResume: (record: SplitRecord) => void
  onClear: () => void
}

const STATUS: Record<SplitStatus, { label: string; color: string; bg: string }> = {
  in_progress: { label: 'In progress', color: 'var(--accent-hover)', bg: 'rgba(16,97,166,0.1)' },
  completed: { label: 'Completed', color: 'var(--success)', bg: 'rgba(26,128,71,0.1)' },
  partial: { label: 'Partially paid', color: 'var(--warn)', bg: 'rgba(154,106,18,0.12)' },
  failed: { label: 'Failed', color: 'var(--danger)', bg: 'rgba(186,43,76,0.1)' },
}

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export function HistoryCard({ records, loaded, loadError, connected, runningId, onResume, onClear }: Props) {
  const [open, setOpen] = useState<string | null>(null)

  return (
    <section className="card rounded-3xl p-5 sm:p-6" aria-labelledby="history-title">
      <div className="flex items-center justify-between">
        <h2 id="history-title" className="display text-lg font-semibold">
          Recent splits
        </h2>
        {records.length > 0 && runningId === null && (
          <button type="button" onClick={onClear} className="min-h-8 text-xs font-semibold" style={{ color: 'var(--muted)' }}>
            Clear
          </button>
        )}
      </div>

      {!connected ? (
        <Empty title="Connect to see your splits" body="Your recent splits are saved in this browser, per wallet." />
      ) : loadError ? (
        <div className="mt-4 flex items-start gap-2 rounded-2xl p-4 text-sm" style={{ background: 'rgba(186,43,76,0.08)', color: 'var(--danger)' }}>
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          Could not read your saved history. New splits will still be recorded.
        </div>
      ) : !loaded ? (
        <div className="mt-4 space-y-3" aria-busy="true" aria-label="Loading splits">
          {[0, 1].map((i) => (
            <div key={i} className="skeleton h-14 w-full" />
          ))}
        </div>
      ) : records.length === 0 ? (
        <Empty title="No splits yet" body="Splits you send will show up here with their status." />
      ) : (
        <ul className="mt-4 space-y-2">
          {records.map((r) => {
            const s = STATUS[r.status]
            const expanded = open === r.id
            const paid = r.items.filter((i) => i.status === 'confirmed').length
            const canResume = r.status === 'partial' || r.status === 'failed'
            return (
              <li key={r.id} className="inner overflow-hidden rounded-2xl">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : r.id)}
                  className="flex min-h-14 w-full items-center gap-3 px-3 py-2.5 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <p className="display text-sm font-semibold tabular-nums">{fmtRaw(r.total)} USDC</p>
                    <p className="text-xs" style={{ color: 'var(--subtle)' }}>
                      {dateFmt.format(r.createdAt)} · {paid}/{r.items.length} paid
                    </p>
                  </div>
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    style={{ color: s.color, background: s.bg }}
                  >
                    {r.status === 'in_progress' && <Loader2 className="size-3 animate-spin" aria-hidden />}
                    {s.label}
                  </span>
                  <ChevronDown className={`size-4 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} style={{ color: 'var(--subtle)' }} aria-hidden />
                </button>
                {expanded && (
                  <div className="border-t px-3 pb-3 pt-2" style={{ borderColor: 'var(--border)' }}>
                    <ul className="space-y-1.5">
                      {r.items.map((it, i) => (
                        <li key={`${it.address}-${i}`} className="flex items-center justify-between gap-2 text-xs">
                          <span className="mono">{shortAddress(it.address)}</span>
                          <span className="flex items-center gap-2 tabular-nums">
                            <span style={{ color: it.status === 'confirmed' ? 'var(--success)' : it.status === 'failed' ? 'var(--danger)' : 'var(--subtle)' }}>
                              {fmtRaw(it.amount)} · {it.status === 'confirmed' ? 'Paid' : it.status === 'failed' ? 'Failed' : it.status === 'sending' ? 'Sending' : 'Waiting'}
                            </span>
                            {it.txHash && (
                              <a
                                href={buildTxExplorerUrl(r.chainId, it.txHash)}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="View transaction on explorer"
                                style={{ color: 'var(--accent-hover)' }}
                              >
                                <ExternalLink className="size-3.5" />
                              </a>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {canResume && (
                      <button type="button" className="btn-ghost mt-3 w-full" disabled={runningId !== null} onClick={() => onResume(r)}>
                        <RotateCw className="size-3.5" /> Retry unpaid recipients
                      </button>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl px-4 py-8 text-center" style={{ background: 'var(--surface-muted)' }}>
      <History className="size-6" style={{ color: 'var(--subtle)' }} aria-hidden />
      <p className="text-sm font-semibold">{title}</p>
      <p className="text-xs" style={{ color: 'var(--muted)' }}>
        {body}
      </p>
    </div>
  )
}
