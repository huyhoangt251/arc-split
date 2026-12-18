# USDC Split Payment

A small dapp for splitting USDC among a group on Arc Testnet. Connect a wallet, enter a total, add recipients by percentage or fixed amount, review what each person receives, and send. Recent splits and their status are listed alongside.

Built with [Arc Studio](https://studio.arc.io)

## Tech stack

- Vite, React, TypeScript, Tailwind CSS
- wagmi, viem and ConnectKit for wallet and USDC transfers

## Development

Prerequisites: [Bun](https://bun.sh).

```bash
bun install
bun run dev      # start the app on port 5173
bunx vite build  # production build (output in dist/)
bun run check    # lint and typecheck
bun run contracts:build   # compile the Solidity contract
```

### Environment variables

- `VITE_SPLITTER_ADDRESS` (optional): address of the deployed splitter contract on Arc Testnet. Leave empty to use separate transfers.

### Notes

- With the splitter contract configured, everyone is paid in a single transaction (plus a one-time USDC approval). Without it, each recipient is paid with its own transfer and you confirm once per person.
- Split history is stored in your browser, per wallet.
- Get test USDC from the Circle faucet before trying a split.

## Splitter contract

`contracts/UsdcSplitter.sol` pays many recipients from the payer's wallet in one transaction. It never holds funds, has no owner, and is intended for Arc Testnet only. It takes the Arc Testnet USDC token address as its single constructor argument. After deploying, set `VITE_SPLITTER_ADDRESS` in `.env` and restart the dev server.
