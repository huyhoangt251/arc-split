import { ConnectKitButton } from 'connectkit'
import { TokenUSDC } from '@web3icons/react'
import { arcTestnet } from 'viem/chains'
import { useAccount } from 'wagmi'

export function Header() {
  const { isConnected, chainId } = useAccount()
  const onArc = chainId === arcTestnet.id

  return (
    <header className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <div className="inner flex size-10 shrink-0 items-center justify-center rounded-xl">
          <TokenUSDC variant="branded" size={26} />
        </div>
        <div className="min-w-0">
          <h1 className="display truncate text-xl font-bold leading-tight sm:text-2xl">USDC Split Payment</h1>
          <p className="hidden text-xs sm:block" style={{ color: 'var(--muted)' }}>
            Pay a group in one go, with a clear share for everyone.
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {isConnected && (
          <span
            className="hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold sm:inline-flex"
            style={{
              background: onArc ? 'rgba(26,128,71,0.1)' : 'rgba(186,43,76,0.1)',
              color: onArc ? 'var(--success)' : 'var(--danger)',
            }}
          >
            <span className="size-1.5 rounded-full" style={{ background: 'currentColor' }} />
            {onArc ? 'Arc Testnet' : 'Wrong network'}
          </span>
        )}
        <ConnectKitButton />
      </div>
    </header>
  )
}
