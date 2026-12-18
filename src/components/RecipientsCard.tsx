import { Plus, Trash2, Users, Wand2 } from 'lucide-react'
import { fmt, MAX_RECIPIENTS, type Computation, type RecipientInput, type SplitMode } from '@/lib/split'

interface Props {
  mode: SplitMode
  onModeChange: (m: SplitMode) => void
  recipients: RecipientInput[]
  computation: Computation
  onChange: (id: string, patch: Partial<RecipientInput>) => void
  onAdd: () => void
  onRemove: (id: string) => void
  onEven: () => void
  disabled: boolean
}

const MODES: { id: SplitMode; label: string }[] = [
  { id: 'percent', label: 'By percentage' },
  { id: 'amount', label: 'By amount' },
]

export function RecipientsCard({
  mode,
  onModeChange,
  recipients,
  computation,
  onChange,
  onAdd,
  onRemove,
  onEven,
  disabled,
}: Props) {
  const filter = (v: string) => {
    const clean = v.replace(/,/g, '')
    return clean === '' || /^\d*\.?\d*$/.test(clean) ? clean : null
  }

  return (
    <section className="card rounded-3xl p-5 sm:p-6" aria-labelledby="recipients-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="recipients-title" className="display text-lg font-semibold">
          Recipients
        </h2>
        <div role="tablist" aria-label="Split method" className="inner inline-flex rounded-xl p-1">
          {MODES.map((m) => (
            <button
              key={m.id}
              role="tab"
              type="button"
              aria-selected={mode === m.id}
              disabled={disabled}
              onClick={() => onModeChange(m.id)}
              className="min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors disabled:opacity-60"
              style={mode === m.id ? { background: 'var(--accent)', color: '#fff' } : { color: 'var(--muted)' }}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {recipients.length === 0 ? (
        <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl px-4 py-10 text-center" style={{ background: 'var(--surface-muted)' }}>
          <Users className="size-6" style={{ color: 'var(--subtle)' }} aria-hidden />
          <div>
            <p className="text-sm font-semibold">No recipients yet</p>
            <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
              Add the wallets that should receive a share.
            </p>
          </div>
          <button type="button" className="btn-ghost" onClick={onAdd} disabled={disabled}>
            <Plus className="size-4" /> Add recipient
          </button>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {recipients.map((r, i) => {
            const row = computation.rows[i]
            return (
              <li key={r.id} className="inner rounded-2xl p-3">
                <div className="flex items-center justify-between pb-2">
                  <span className="label">Recipient {i + 1}</span>
                  <button
                    type="button"
                    aria-label={`Remove recipient ${i + 1}`}
                    disabled={disabled}
                    onClick={() => onRemove(r.id)}
                    className="flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-black/5 disabled:opacity-40"
                    style={{ color: 'var(--subtle)' }}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-[1fr_9rem]">
                  <div>
                    <input
                      className="field mono text-[13px]"
                      placeholder="0x… wallet address"
                      aria-label={`Recipient ${i + 1} wallet address`}
                      aria-invalid={Boolean(row?.addressError)}
                      spellCheck={false}
                      autoComplete="off"
                      value={r.address}
                      disabled={disabled}
                      onChange={(e) => onChange(r.id, { address: e.target.value.trim() })}
                    />
                    {row?.addressError && (
                      <p role="alert" className="mt-1 text-xs" style={{ color: 'var(--danger)' }}>
                        {row.addressError}
                      </p>
                    )}
                  </div>
                  <div>
                    <div className="relative">
                      <input
                        className="field pr-14 text-right tabular-nums"
                        inputMode="decimal"
                        placeholder={mode === 'percent' ? '0' : '0.00'}
                        aria-label={`Recipient ${i + 1} ${mode === 'percent' ? 'percentage' : 'amount in USDC'}`}
                        aria-invalid={Boolean(row?.valueError)}
                        autoComplete="off"
                        value={r.value}
                        disabled={disabled}
                        onChange={(e) => {
                          const v = filter(e.target.value)
                          if (v !== null) onChange(r.id, { value: v })
                        }}
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold" style={{ color: 'var(--subtle)' }}>
                        {mode === 'percent' ? '%' : 'USDC'}
                      </span>
                    </div>
                    {row?.valueError && (
                      <p role="alert" className="mt-1 text-right text-xs" style={{ color: 'var(--danger)' }}>
                        {row.valueError}
                      </p>
                    )}
                  </div>
                </div>
                {row?.share && !row.valueError && (
                  <p className="mt-2 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                    Receives <span className="font-semibold" style={{ color: 'var(--ink)' }}>{fmt(row.share)} USDC</span>
                    {mode === 'amount' && row.shareBps !== null ? ` · ${(row.shareBps / 100).toFixed(2)}%` : ''}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {recipients.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn-ghost" onClick={onAdd} disabled={disabled || recipients.length >= MAX_RECIPIENTS}>
            <Plus className="size-4" /> Add recipient
          </button>
          <button type="button" className="btn-ghost" onClick={onEven} disabled={disabled || recipients.length < 2}>
            <Wand2 className="size-4" /> Split evenly
          </button>
          {recipients.length >= MAX_RECIPIENTS && (
            <span className="self-center text-xs" style={{ color: 'var(--muted)' }}>
              Maximum of {MAX_RECIPIENTS} recipients
            </span>
          )}
        </div>
      )}
    </section>
  )
}
