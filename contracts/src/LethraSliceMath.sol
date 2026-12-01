// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title LethraSliceMath
/// @notice Pure helpers for Lethra sealed orders: how a slice is hashed into a leaf, how a Merkle proof is checked, how the
///         sealed terms are committed, and how much quote token a fill moves. The site mirrors every function here in
///         TypeScript (src/lib/desk/slices.ts) and the tests check both give the same bytes.
library LethraSliceMath {
    /// The trader sells base and receives quote.
    uint8 internal constant SIDE_SELL = 0;
    /// The trader buys base and pays quote.
    uint8 internal constant SIDE_BUY = 1;

    /// A price is the raw quote units paid for one whole base token (10^baseDecimals raw base units), scaled by 1e18.
    /// Example: WETH (18 decimals) at 3,000 USDG (6 decimals) is 3_000 * 1e6 * 1e18 = 3e27.
    uint256 internal constant PRICE_SCALE = 1e18;

    /// Upper bound for amounts (raw units).
    uint256 internal constant MAX_AMOUNT = type(uint128).max;
    /// Upper bound for prices, so a quote never overflows 256 bits.
    uint256 internal constant MAX_PRICE = type(uint160).max;

    /// Domain tag of the terms commitment.
    bytes32 internal constant TERMS_TAG = keccak256("lethra.terms.v1");

    /// One slice of a sealed order. A trader cuts an order into slices off chain and posts only the Merkle root of their
    /// leaves (padded with random leaves so the count stays hidden). A slice becomes public only when a counterparty fills it.
    struct Slice {
        uint8 side; // SIDE_SELL or SIDE_BUY
        uint256 amount; // base units this slice offers at most
        uint256 price; // quote per whole base unit, 1e18 scale
        address taker; // address allowed to fill it, or zero for whoever holds the slice
        bytes32 salt; // random, so a leaf cannot be guessed from its terms
    }

    /// Leaf hash of a slice: 0x00 prefix (leaves) vs 0x01 prefix (inner nodes), so a node can never pass as a leaf.
    function leafOf(Slice memory s) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(bytes1(0x00), keccak256(abi.encode(s.side, s.amount, s.price, s.taker, s.salt))));
    }

    /// Inner node: sorted pair, so a proof needs no left/right flags.
    function nodeOf(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return a < b ? keccak256(abi.encodePacked(bytes1(0x01), a, b)) : keccak256(abi.encodePacked(bytes1(0x01), b, a));
    }

    /// True when `leaf` with `proof` hashes up to `root`.
    function verify(bytes32[] memory proof, bytes32 root, bytes32 leaf) internal pure returns (bool) {
        bytes32 h = leaf;
        for (uint256 i = 0; i < proof.length; i++) h = nodeOf(h, proof[i]);
        return h == root;
    }

    /// Commitment to the order's sealed terms. Stored on chain at posting; opened only if the trader chooses to.
    function termsHash(uint8 side, uint256 size, uint256 limitPrice, bytes32 root, bytes32 salt)
        internal
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(TERMS_TAG, side, size, limitPrice, root, salt));
    }

    /// Quote moved for `amount` base at `price`, given the base token's unit (10^decimals). Rounded in the trader's
    /// favour: up when the trader receives quote (sell), down when the trader pays quote (buy).
    function quoteFor(uint256 amount, uint256 price, uint256 baseUnit, bool roundUp) internal pure returns (uint256) {
        uint256 den = baseUnit * PRICE_SCALE;
        uint256 q = mulDiv(amount, price, den);
        if (roundUp && mulmod(amount, price, den) != 0) q += 1;
        return q;
    }

    /// floor(x * y / d) with a 512-bit intermediate product (the well-known full-precision method). Reverts if d == 0 or
    /// the result does not fit 256 bits; callers bound x, y and d so neither happens.
    function mulDiv(uint256 x, uint256 y, uint256 d) internal pure returns (uint256 result) {
        unchecked {
            uint256 prod0;
            uint256 prod1;
            assembly {
                let mm := mulmod(x, y, not(0))
                prod0 := mul(x, y)
                prod1 := sub(sub(mm, prod0), lt(mm, prod0))
            }
            if (prod1 == 0) {
                require(d > 0, "div0");
                return prod0 / d;
            }
            require(d > prod1, "overflow");
            uint256 remainder;
            assembly {
                remainder := mulmod(x, y, d)
                prod1 := sub(prod1, gt(remainder, prod0))
                prod0 := sub(prod0, remainder)
            }
            uint256 twos = d & (~d + 1);
            assembly {
                d := div(d, twos)
                prod0 := div(prod0, twos)
                twos := add(div(sub(0, twos), twos), 1)
            }
            prod0 |= prod1 * twos;
            uint256 inverse = (3 * d) ^ 2;
            inverse *= 2 - d * inverse;
            inverse *= 2 - d * inverse;
            inverse *= 2 - d * inverse;
            inverse *= 2 - d * inverse;
            inverse *= 2 - d * inverse;
            inverse *= 2 - d * inverse;
            result = prod0 * inverse;
        }
    }
}
