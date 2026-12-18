import { isAddress, parseAbi, type Address } from 'viem'

/**
 * Address of the deployed UsdcSplitter on Arc Testnet, read from `VITE_SPLITTER_ADDRESS`.
 * When it is not set (or not a valid address) the app pays each recipient with its own
 * USDC transfer instead.
 */
const configured = import.meta.env.VITE_SPLITTER_ADDRESS as string | undefined

export const SPLITTER_ADDRESS: Address | null =
  configured && isAddress(configured.trim()) ? (configured.trim() as Address) : null

export const splitterAbi = parseAbi([
  'function split(address[] recipients, uint256[] amounts) returns (uint256 splitId)',
  'function previewTotal(uint256[] amounts) pure returns (uint256)',
  'function MAX_RECIPIENTS() view returns (uint256)',
  'event SplitPayment(uint256 indexed splitId, address indexed payer, address indexed recipient, uint256 amount)',
  'event SplitExecuted(uint256 indexed splitId, address indexed payer, uint256 totalAmount, uint256 recipientCount)',
])
