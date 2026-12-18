import { Amount } from '@/onchain-money'
import { fmt } from '@/lib/split'

interface Props {
  value: string
  onChange: (v: string) => void
  balance: Amount | undefined
  balanceLoading: boolean
  connected: boolean
  error?: string
  disabled: boolean
}

export function TotalCard({ value, onChange, balance, balanceLoading, connected, error, disabled }: Props) {
  return (
    <section className="card rounded-3xl p-5 sm:p-6" aria-labelledby="total-label">
      <label id="total-label" htmlFor="total" className="label">
        Total to split
      </label>
      <div className="mt-3 flex items-baseline gap-2">
        <input
          id="total"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={value}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          onChange={(e) => {
            const v = e.target.value.replace(/,/g, '')
            if (v === '' || /^\d*\.?\d*$/.test(v)) onChange(v)
          }}
          className="display w-full min-w-0 bg-transparent text-5xl font-bold tabular-nums outline-none placeholder:text-slate-300 disabled:opacity-60"
        />
        <span className="display text-xl font-semibold" style={{ color: 'var(--subtle)' }}>
          USDC
        </span>
      </div>
      <div className="mt-3 flex min-h-6 flex-wrap items-center justify-between gap-2 text-xs">
        <span role={error ? 'alert' : undefined} style={{ color: error ? 'var(--danger)' : 'var(--muted)' }}>
          {error ?? 'This amount is divided among the recipients below.'}
        </span>
        {connected ? (
          balanceLoading ? (
            <span className="skeleton inline-block h-4 w-28" aria-label="Loading balance" />
          ) : balance ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange(balance.toString())}
              className="min-h-8 font-semibold tabular-nums disabled:opacity-40"
              style={{ color: 'var(--accent-hover)' }}
            >
              Balance: {fmt(balance)} · Max
            </button>
          ) : (
            <span style={{ color: 'var(--subtle)' }}>Balance unavailable</span>
          )
        ) : null}
      </div>
    </section>
  )
}
