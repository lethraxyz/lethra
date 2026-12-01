// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {LethraSliceMath} from "./LethraSliceMath.sol";

interface ILethraERC20 {
    function balanceOf(address) external view returns (uint256);
    function allowance(address, address) external view returns (uint256);
    function decimals() external view returns (uint8);
}

/// @title LethraSealedDesk
/// @notice Sealed resting orders on Robinhood Chain. A trader posts an order as a Merkle root of its slices plus a hash of its
///         terms, and escrows a public "cover" in the base and/or quote token. The size, the limit and (if the trader covers
///         both tokens) the side stay off the chain. A counterparty who was given a slice fills it, up to the slice's amount,
///         at the slice's exact price: only that slice's side, amount and price become public. The rest stays sealed.
/// @dev    Rules, all enforced here:
///         - Only the order's owner can take its escrow back (cancel), at any time, before or after expiry. Nobody else can
///           move escrow except through a fill that pays the owner at the owner's own slice price.
///         - Fills: the slice must be in the posted root, the caller must be the slice's taker when one is named, the
///           cumulative fill of a slice never exceeds its amount, the cover must hold what the fill pays out, the order must
///           be open and not expired.
///         - Tokens: ERC-20 only (no native ETH in v1). Every transfer in is measured; a token that delivers less than asked
///           (fee-on-transfer) is refused. No-return tokens (USDT style) are accepted.
///         - No owner, no admin, no fee, no pause, no upgrade. Reentrancy guarded; checks-effects-interactions.
contract LethraSealedDesk {
    // ---- reason bits (mirrored in src/lib/desk/reasons.ts) ----
    uint256 public constant R_NOT_FOUND = 1 << 0;
    uint256 public constant R_CLOSED = 1 << 1;
    uint256 public constant R_EXPIRED = 1 << 2;
    uint256 public constant R_BAD_PROOF = 1 << 3;
    uint256 public constant R_WRONG_TAKER = 1 << 4;
    uint256 public constant R_ZERO_AMOUNT = 1 << 5;
    uint256 public constant R_OVER_SLICE = 1 << 6;
    uint256 public constant R_OVER_COVER = 1 << 7;
    uint256 public constant R_TAKER_FUNDS = 1 << 8;
    uint256 public constant R_TAKER_ALLOWANCE = 1 << 9;
    uint256 public constant R_BAD_SIDE = 1 << 10;
    uint256 public constant R_DUST = 1 << 11;
    uint256 public constant R_TOO_LARGE = 1 << 12;
    uint256 public constant R_SAME_TOKEN = 1 << 13;
    uint256 public constant R_NOT_TOKEN = 1 << 14;
    uint256 public constant R_ZERO_COVER = 1 << 15;
    uint256 public constant R_ZERO_ROOT = 1 << 16;
    uint256 public constant R_ROOT_USED = 1 << 17;
    uint256 public constant R_BAD_EXPIRY = 1 << 18;
    uint256 public constant R_OWNER_FUNDS = 1 << 19;
    uint256 public constant R_OWNER_ALLOWANCE = 1 << 20;
    uint256 public constant R_NOT_OWNER = 1 << 21;
    uint256 public constant R_SELF_FILL = 1 << 22;

    /// Longest an order may rest.
    uint256 public constant MAX_LIFETIME = 90 days;
    /// Base tokens with more decimals than this are refused (keeps baseUnit * 1e18 small).
    uint8 public constant MAX_DECIMALS = 30;

    struct Order {
        address owner;
        uint64 expiry;
        uint32 fills;
        bool open;
        address base;
        address quote;
        uint256 baseUnit; // 10 ** base.decimals()
        uint256 baseCover; // base still in escrow for this order
        uint256 quoteCover; // quote still in escrow for this order
        bytes32 root; // Merkle root of the slice leaves
        bytes32 termsHash; // LethraSliceMath.termsHash(side, size, limit, root, salt)
        uint64 postedAt;
    }

    uint256 public orderCount;
    mapping(uint256 => Order) internal _orders;
    /// Base units already filled per order per slice leaf.
    mapping(uint256 => mapping(bytes32 => uint256)) public filledOf;
    /// A root can be posted once, so a slice of one order can never fill another.
    mapping(bytes32 => bool) public rootUsed;
    /// Sum of every open order's cover, per token. The contract's balance of a token is never below it.
    mapping(address => uint256) public escrowed;

    uint256 private _lock = 1;

    event Posted(
        uint256 indexed id,
        address indexed owner,
        address indexed base,
        address quote,
        uint256 baseCover,
        uint256 quoteCover,
        bytes32 root,
        bytes32 termsHash,
        uint64 expiry
    );
    event Filled(
        uint256 indexed id,
        address indexed taker,
        bytes32 indexed leaf,
        uint32 fillNo,
        uint8 side,
        uint256 amount,
        uint256 price,
        uint256 quoteAmount,
        uint256 sliceFilled,
        uint256 sliceAmount
    );
    event Cancelled(uint256 indexed id, address indexed owner, uint256 baseReturned, uint256 quoteReturned);

    error Refused(uint256 reasons);
    error TransferFailed(address token);
    error NotExact(address token, uint256 expected, uint256 received);
    error Reentrant();

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrant();
        _lock = 2;
        _;
        _lock = 1;
    }

    // ------------------------------------------------------------------ post

    /// @notice Posts a sealed order and pulls its cover from the caller. Approve both tokens first (only those with cover).
    /// @return id The new order id (1-based).
    function post(
        address base,
        address quote,
        uint256 baseCover,
        uint256 quoteCover,
        bytes32 root,
        bytes32 terms,
        uint64 expiry
    ) external nonReentrant returns (uint256 id) {
        uint256 r = checkPost(msg.sender, base, quote, baseCover, quoteCover, root, expiry);
        if (r != 0) revert Refused(r);
        uint256 unit = 10 ** uint256(ILethraERC20(base).decimals());

        id = ++orderCount;
        rootUsed[root] = true;
        Order storage o = _orders[id];
        o.owner = msg.sender;
        o.expiry = expiry;
        o.open = true;
        o.base = base;
        o.quote = quote;
        o.baseUnit = unit;
        o.baseCover = baseCover;
        o.quoteCover = quoteCover;
        o.root = root;
        o.termsHash = terms;
        o.postedAt = uint64(block.timestamp);
        escrowed[base] += baseCover;
        escrowed[quote] += quoteCover;

        emit Posted(id, msg.sender, base, quote, baseCover, quoteCover, root, terms, expiry);

        if (baseCover > 0) _pullExact(base, msg.sender, baseCover);
        if (quoteCover > 0) _pullExact(quote, msg.sender, quoteCover);
    }

    /// @notice Reason bits for post(); 0 means it would go through.
    function checkPost(
        address owner,
        address base,
        address quote,
        uint256 baseCover,
        uint256 quoteCover,
        bytes32 root,
        uint64 expiry
    ) public view returns (uint256 r) {
        if (base == quote) r |= R_SAME_TOKEN;
        if (base.code.length == 0 || quote.code.length == 0) {
            r |= R_NOT_TOKEN;
        } else {
            (bool ok, uint8 dec) = _decimals(base);
            if (!ok || dec > MAX_DECIMALS) r |= R_NOT_TOKEN;
        }
        if (baseCover == 0 && quoteCover == 0) r |= R_ZERO_COVER;
        if (baseCover > LethraSliceMath.MAX_AMOUNT || quoteCover > LethraSliceMath.MAX_AMOUNT) r |= R_TOO_LARGE;
        if (root == bytes32(0)) r |= R_ZERO_ROOT;
        if (rootUsed[root]) r |= R_ROOT_USED;
        if (expiry <= block.timestamp || expiry > block.timestamp + MAX_LIFETIME) r |= R_BAD_EXPIRY;
        if (r & R_NOT_TOKEN == 0) {
            if (baseCover > 0) {
                if (_balance(base, owner) < baseCover) r |= R_OWNER_FUNDS;
                if (_allowance(base, owner) < baseCover) r |= R_OWNER_ALLOWANCE;
            }
            if (quoteCover > 0) {
                if (_balance(quote, owner) < quoteCover) r |= R_OWNER_FUNDS;
                if (_allowance(quote, owner) < quoteCover) r |= R_OWNER_ALLOWANCE;
            }
        }
    }

    // ------------------------------------------------------------------ fill

    /// @notice Fills `amount` base of one slice of order `id`. The caller is the counterparty: for a sell slice the caller
    ///         pays quote and receives base from the cover; for a buy slice the caller delivers base and receives quote.
    ///         Approve the token you pay first.
    function fill(uint256 id, LethraSliceMath.Slice calldata s, bytes32[] calldata proof, uint256 amount)
        external
        nonReentrant
        returns (uint256 quoteAmount)
    {
        uint256 r;
        (r, quoteAmount) = _checkFill(id, s, proof, amount, msg.sender, true);
        if (r != 0) revert Refused(r);
        bytes32 leaf = LethraSliceMath.leafOf(s);
        uint256 sliceFilled = filledOf[id][leaf] + amount;
        filledOf[id][leaf] = sliceFilled;
        _settle(id, leaf, s.side, amount, s.price, quoteAmount, sliceFilled, s.amount);
    }

    function _settle(
        uint256 id,
        bytes32 leaf,
        uint8 side,
        uint256 amount,
        uint256 price,
        uint256 quoteAmount,
        uint256 sliceFilled,
        uint256 sliceAmount
    ) private {
        Order storage o = _orders[id];
        uint32 fillNo = ++o.fills;
        if (side == LethraSliceMath.SIDE_SELL) {
            // Owner sells base: base leaves the cover to the taker; the taker's quote goes to the owner.
            o.baseCover -= amount;
            escrowed[o.base] -= amount;
        } else {
            // Owner buys base: quote leaves the cover to the taker; the taker's base goes to the owner.
            o.quoteCover -= quoteAmount;
            escrowed[o.quote] -= quoteAmount;
        }
        emit Filled(id, msg.sender, leaf, fillNo, side, amount, price, quoteAmount, sliceFilled, sliceAmount);
        if (side == LethraSliceMath.SIDE_SELL) {
            _pullExact(o.quote, msg.sender, quoteAmount);
            _push(o.quote, o.owner, quoteAmount);
            _push(o.base, msg.sender, amount);
        } else {
            _pullExact(o.base, msg.sender, amount);
            _push(o.base, o.owner, amount);
            _push(o.quote, msg.sender, quoteAmount);
        }
    }

    /// @notice Reason bits for fill() from `taker`; 0 means it would go through. Also returns the quote amount it moves.
    function checkFill(
        uint256 id,
        LethraSliceMath.Slice calldata s,
        bytes32[] calldata proof,
        uint256 amount,
        address taker
    ) external view returns (uint256 reasons, uint256 quoteAmount) {
        return _checkFill(id, s, proof, amount, taker, true);
    }

    function _checkFill(
        uint256 id,
        LethraSliceMath.Slice calldata s,
        bytes32[] calldata proof,
        uint256 amount,
        address taker,
        bool withFunds
    ) internal view returns (uint256 r, uint256 q) {
        Order storage o = _orders[id];
        if (id == 0 || id > orderCount) return (R_NOT_FOUND, 0);
        if (!o.open) r |= R_CLOSED;
        if (block.timestamp >= o.expiry) r |= R_EXPIRED;
        if (taker == o.owner) r |= R_SELF_FILL;
        if (s.side > LethraSliceMath.SIDE_BUY) r |= R_BAD_SIDE;
        if (s.amount > LethraSliceMath.MAX_AMOUNT || s.price > LethraSliceMath.MAX_PRICE || amount > LethraSliceMath.MAX_AMOUNT) {
            return (r | R_TOO_LARGE, 0);
        }
        bytes32 leaf = LethraSliceMath.leafOf(s);
        if (!LethraSliceMath.verify(proof, o.root, leaf)) r |= R_BAD_PROOF;
        if (s.taker != address(0) && s.taker != taker) r |= R_WRONG_TAKER;
        if (amount == 0) r |= R_ZERO_AMOUNT;
        if (filledOf[id][leaf] + amount > s.amount) r |= R_OVER_SLICE;

        bool sell = s.side == LethraSliceMath.SIDE_SELL;
        q = LethraSliceMath.quoteFor(amount, s.price, o.baseUnit, sell);
        if (amount > 0 && q == 0) r |= R_DUST;
        if (sell) {
            if (amount > o.baseCover) r |= R_OVER_COVER;
        } else {
            if (q > o.quoteCover) r |= R_OVER_COVER;
        }
        if (withFunds) {
            address payToken = sell ? o.quote : o.base;
            uint256 pay = sell ? q : amount;
            if (_balance(payToken, taker) < pay) r |= R_TAKER_FUNDS;
            if (_allowance(payToken, taker) < pay) r |= R_TAKER_ALLOWANCE;
        }
    }

    // ------------------------------------------------------------------ cancel

    /// @notice Closes order `id` and returns all of its remaining cover to its owner. Owner only; any time.
    function cancel(uint256 id) external nonReentrant {
        uint256 r = checkCancel(id, msg.sender);
        if (r != 0) revert Refused(r);
        Order storage o = _orders[id];
        uint256 b = o.baseCover;
        uint256 q = o.quoteCover;
        o.open = false;
        o.baseCover = 0;
        o.quoteCover = 0;
        escrowed[o.base] -= b;
        escrowed[o.quote] -= q;
        emit Cancelled(id, msg.sender, b, q);
        if (b > 0) _push(o.base, msg.sender, b);
        if (q > 0) _push(o.quote, msg.sender, q);
    }

    /// @notice Reason bits for cancel() from `caller`; 0 means it would go through.
    function checkCancel(uint256 id, address caller) public view returns (uint256 r) {
        if (id == 0 || id > orderCount) return R_NOT_FOUND;
        Order storage o = _orders[id];
        if (o.owner != caller) r |= R_NOT_OWNER;
        if (!o.open) r |= R_CLOSED;
    }

    // ------------------------------------------------------------------ views

    function getOrder(uint256 id) external view returns (Order memory) {
        return _orders[id];
    }

    /// @notice True when (side, size, limit, salt) open the order's terms commitment. Pure check: pass it to eth_call only
    ///         if you accept that your RPC provider sees the values; the site checks it in the browser instead.
    function termsMatch(uint256 id, uint8 side, uint256 size, uint256 limitPrice, bytes32 salt) external view returns (bool) {
        Order storage o = _orders[id];
        return o.termsHash != bytes32(0) && o.termsHash == LethraSliceMath.termsHash(side, size, limitPrice, o.root, salt);
    }

    function leafOf(LethraSliceMath.Slice calldata s) external pure returns (bytes32) {
        return LethraSliceMath.leafOf(s);
    }

    function quoteFor(uint256 amount, uint256 price, uint256 baseUnit, bool roundUp) external pure returns (uint256) {
        return LethraSliceMath.quoteFor(amount, price, baseUnit, roundUp);
    }

    // ------------------------------------------------------------------ token plumbing

    function _pullExact(address token, address from, uint256 amount) private {
        uint256 before = _balance(token, address(this));
        _call(token, abi.encodeWithSelector(0x23b872dd, from, address(this), amount)); // transferFrom
        uint256 received = _balance(token, address(this)) - before;
        if (received != amount) revert NotExact(token, amount, received);
    }

    function _push(address token, address to, uint256 amount) private {
        _call(token, abi.encodeWithSelector(0xa9059cbb, to, amount)); // transfer
    }

    function _call(address token, bytes memory data) private {
        if (token.code.length == 0) revert TransferFailed(token);
        (bool ok, bytes memory ret) = token.call(data);
        if (!ok || (ret.length != 0 && (ret.length < 32 || abi.decode(ret, (uint256)) != 1))) revert TransferFailed(token);
    }

    function _balance(address token, address who) private view returns (uint256 v) {
        (bool ok, bytes memory ret) = token.staticcall(abi.encodeWithSelector(ILethraERC20.balanceOf.selector, who));
        if (ok && ret.length >= 32) v = abi.decode(ret, (uint256));
    }

    function _allowance(address token, address who) private view returns (uint256 v) {
        (bool ok, bytes memory ret) =
            token.staticcall(abi.encodeWithSelector(ILethraERC20.allowance.selector, who, address(this)));
        if (ok && ret.length >= 32) v = abi.decode(ret, (uint256));
    }

    function _decimals(address token) private view returns (bool, uint8) {
        (bool ok, bytes memory ret) = token.staticcall(abi.encodeWithSelector(ILethraERC20.decimals.selector));
        if (!ok || ret.length < 32) return (false, 0);
        uint256 d = abi.decode(ret, (uint256));
        if (d > type(uint8).max) return (false, 0);
        return (true, uint8(d));
    }
}
