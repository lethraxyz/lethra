// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {LethraSealedDesk} from "../src/LethraSealedDesk.sol";
import {LethraSliceMath} from "../src/LethraSliceMath.sol";
import {LethraTestToken} from "./LethraMocks.sol";

/// Random posts, fills, cancels and stray donations from several actors.
contract LethraDeskHandler is Test {
    LethraSealedDesk public desk;
    LethraTestToken public base;
    LethraTestToken public quote;
    address[4] public actors = [address(0x1001), address(0x1002), address(0x1003), address(0x1004)];

    struct Kept {
        LethraSliceMath.Slice[2] s;
        bytes32[2] leaf;
        bytes32 other; // sibling pair hash for the 4-leaf tree
    }

    mapping(uint256 => Kept) internal kept;
    uint256 public posts;
    uint256 public fills;
    uint256 public cancels;
    uint256 public refusedOutsiders;

    constructor(LethraSealedDesk d, LethraTestToken b, LethraTestToken q) {
        desk = d;
        base = b;
        quote = q;
        for (uint256 i = 0; i < 4; i++) {
            b.mint(actors[i], 1e30);
            q.mint(actors[i], 1e30);
            vm.startPrank(actors[i]);
            b.approve(address(d), type(uint256).max);
            q.approve(address(d), type(uint256).max);
            vm.stopPrank();
        }
    }

    Kept internal draft;

    function _draft(uint256 seed, uint96 bc, bool buy) internal returns (bytes32 root) {
        uint8 side = buy ? 1 : 0;
        draft.s[0] =
            LethraSliceMath.Slice(side, uint256(bc) / 2 + 1, bound(seed, 1, 1e24), address(0), keccak256(abi.encode(seed, 0)));
        draft.s[1] =
            LethraSliceMath.Slice(side, uint256(bc) + 7, bound(seed >> 8, 1, 1e24), address(0), keccak256(abi.encode(seed, 1)));
        draft.leaf[0] = LethraSliceMath.leafOf(draft.s[0]);
        draft.leaf[1] = LethraSliceMath.leafOf(draft.s[1]);
        draft.other = LethraSliceMath.nodeOf(keccak256(abi.encode("p", seed, 2)), keccak256(abi.encode("p", seed, 3)));
        root = LethraSliceMath.nodeOf(LethraSliceMath.nodeOf(draft.leaf[0], draft.leaf[1]), draft.other);
    }

    function post(uint256 who, uint256 seed, uint96 bc, uint96 qc, bool buy) external {
        if (bc == 0 && qc == 0) bc = 1;
        bytes32 root = _draft(seed, bc, buy);
        if (desk.rootUsed(root)) return;
        vm.prank(actors[who % 4]);
        uint256 id = desk.post(address(base), address(quote), bc, qc, root, bytes32(seed), uint64(block.timestamp + 1 days));
        kept[id] = draft;
        posts++;
    }

    function fill(uint256 idSeed, uint256 who, uint256 which, uint256 amount) external {
        uint256 n = desk.orderCount();
        if (n == 0) return;
        uint256 id = idSeed % n + 1;
        Kept storage k = kept[id];
        uint256 w = which % 2;
        bytes32[] memory proof = new bytes32[](2);
        proof[0] = k.leaf[1 - w];
        proof[1] = k.other;
        address a = actors[who % 4];
        amount = bound(amount, 0, k.s[w].amount);
        (uint256 r,) = desk.checkFill(id, k.s[w], proof, amount, a);
        if (r != 0) return;
        vm.prank(a);
        desk.fill(id, k.s[w], proof, amount);
        fills++;
    }

    function cancel(uint256 idSeed, uint256 who) external {
        uint256 n = desk.orderCount();
        if (n == 0) return;
        uint256 id = idSeed % n + 1;
        address a = actors[who % 4];
        if (desk.checkCancel(id, a) != 0) {
            vm.prank(a);
            try desk.cancel(id) {
                revert("outsider cancelled");
            } catch {
                refusedOutsiders++;
            }
            return;
        }
        vm.prank(a);
        desk.cancel(id);
        cancels++;
    }

    /// True when neither kept slice of order `id` is filled beyond its amount.
    function slicesWithinAmount(uint256 id) external view returns (bool) {
        Kept storage k = kept[id];
        return desk.filledOf(id, k.leaf[0]) <= k.s[0].amount && desk.filledOf(id, k.leaf[1]) <= k.s[1].amount;
    }

    function donate(uint96 v) external {
        base.mint(address(desk), v);
    }

    function warp(uint32 dt) external {
        vm.warp(block.timestamp + (dt % 2 days));
    }
}

contract LethraSealedDeskInvariant is Test {
    LethraSealedDesk desk;
    LethraTestToken base;
    LethraTestToken quote;
    LethraDeskHandler h;

    function setUp() public {
        vm.warp(1_800_000_000);
        desk = new LethraSealedDesk();
        base = new LethraTestToken("Base", "B", 18);
        quote = new LethraTestToken("Quote", "Q", 6);
        h = new LethraDeskHandler(desk, base, quote);
        targetContract(address(h));
    }

    /// escrowed == sum of open orders' remaining cover, per token.
    function invariant_escrowEqualsOpenCover() public view {
        uint256 n = desk.orderCount();
        uint256 sb;
        uint256 sq;
        for (uint256 i = 1; i <= n; i++) {
            LethraSealedDesk.Order memory o = desk.getOrder(i);
            if (o.open) {
                sb += o.baseCover;
                sq += o.quoteCover;
            } else {
                assertEq(o.baseCover + o.quoteCover, 0);
            }
        }
        assertEq(desk.escrowed(address(base)), sb);
        assertEq(desk.escrowed(address(quote)), sq);
    }

    /// The contract always holds at least what it owes (donations only add).
    function invariant_balanceCoversEscrow() public view {
        assertGe(base.balanceOf(address(desk)), desk.escrowed(address(base)));
        assertEq(quote.balanceOf(address(desk)), desk.escrowed(address(quote)));
    }

    /// No slice ever fills beyond its amount, and every order came from a post.
    function invariant_slicesWithinAmount() public view {
        uint256 n = desk.orderCount();
        assertEq(n, h.posts());
        for (uint256 i = 1; i <= n; i++) assertTrue(h.slicesWithinAmount(i));
    }
}
