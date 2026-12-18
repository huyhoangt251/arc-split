// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title USDC Split Payment
/// @notice Non-custodial batch USDC payments intended for Arc Testnet only, never mainnet.
/// @dev Uses ERC-20 USDC base units (6 decimals), not native gas transfers.
/// Transfers go directly from payer to recipients; there is no deposit or withdrawal flow.
/// Unsolicited token transfers to this address cannot be prevented or recovered.
contract UsdcSplitter is ReentrancyGuard {
    /// @notice Maximum number of recipients allowed in one split.
    uint256 public constant MAX_RECIPIENTS = 100;

    /// @notice ERC-20 USDC token selected at construction.
    IERC20 public immutable usdc;

    /// @notice Number of successfully executed splits; the first split has ID 1.
    uint256 public splitCount;

    /// @notice The constructor received the zero token address.
    error InvalidUsdcAddress();

    /// @notice A split must have at least one recipient.
    error EmptyRecipients();

    /// @notice Recipient and amount array lengths differ.
    error LengthMismatch();

    /// @notice The recipient count exceeds MAX_RECIPIENTS.
    error TooManyRecipients();

    /// @notice A recipient is the zero address or this contract.
    /// @param index Position of the invalid recipient.
    error InvalidRecipient(uint256 index);

    /// @notice A payment amount is zero.
    /// @param index Position of the invalid amount.
    error ZeroAmount(uint256 index);

    /// @notice Emitted for each successful payment within a split.
    /// @param splitId Identifier of the split.
    /// @param payer Address providing the USDC.
    /// @param recipient Address receiving the payment.
    /// @param amount Payment in USDC base units.
    event SplitPayment(
        uint256 indexed splitId,
        address indexed payer,
        address indexed recipient,
        uint256 amount
    );

    /// @notice Emitted after all payments in a split succeed.
    /// @param splitId Identifier of the split.
    /// @param payer Address providing the USDC.
    /// @param totalAmount Total paid in USDC base units.
    /// @param recipientCount Number of payments executed.
    event SplitExecuted(
        uint256 indexed splitId,
        address indexed payer,
        uint256 totalAmount,
        uint256 recipientCount
    );

    /// @notice Sets the ERC-20 USDC token for the Arc Testnet deployment.
    /// @param usdc_ Nonzero address of the ERC-20 USDC contract on Arc Testnet.
    constructor(address usdc_) {
        if (usdc_ == address(0)) revert InvalidUsdcAddress();
        usdc = IERC20(usdc_);
    }

    /// @notice Pays multiple recipients directly from the caller in one transaction.
    /// @dev The caller must approve this contract for at least the total beforehand.
    /// Self-payments and duplicate recipients are allowed. All validation precedes
    /// transfers; any failed transfer reverts payments, events, and the counter.
    /// Total and counter arithmetic is checked for overflow by Solidity.
    /// @param recipients Addresses receiving USDC, excluding zero and this contract.
    /// @param amounts Positive USDC amounts in base units, aligned with recipients.
    /// @return splitId Newly assigned sequential split identifier.
    function split(address[] calldata recipients, uint256[] calldata amounts)
        external
        nonReentrant
        returns (uint256 splitId)
    {
        uint256 count = recipients.length;
        if (count == 0) revert EmptyRecipients();
        if (count != amounts.length) revert LengthMismatch();
        if (count > MAX_RECIPIENTS) revert TooManyRecipients();

        uint256 totalAmount;
        for (uint256 i = 0; i < count; ++i) {
            if (recipients[i] == address(0) || recipients[i] == address(this)) {
                revert InvalidRecipient(i);
            }
            if (amounts[i] == 0) revert ZeroAmount(i);
            totalAmount += amounts[i];
        }

        splitId = ++splitCount;
        for (uint256 i = 0; i < count; ++i) {
            SafeERC20.safeTransferFrom(usdc, msg.sender, recipients[i], amounts[i]);
            emit SplitPayment(splitId, msg.sender, recipients[i], amounts[i]);
        }

        emit SplitExecuted(splitId, msg.sender, totalAmount, count);
    }

    /// @notice Sums USDC amounts without performing transfers or split validation.
    /// @dev Empty arrays return zero; zero entries are allowed. Overflow reverts.
    /// @param amounts USDC amounts in base units to sum.
    /// @return totalAmount Sum of the supplied amounts in USDC base units.
    function previewTotal(uint256[] calldata amounts)
        external
        pure
        returns (uint256 totalAmount)
    {
        for (uint256 i = 0; i < amounts.length; ++i) {
            totalAmount += amounts[i];
        }
    }
}
