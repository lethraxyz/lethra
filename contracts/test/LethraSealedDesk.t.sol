// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {LethraBase} from "./LethraBase.sol";
import {LethraSealedDesk} from "../src/LethraSealedDesk.sol";
import {LethraSliceMath} from "../src/LethraSliceMath.sol";
import {
    LethraTestToken,
    LethraFeeToken,
    LethraNoReturnToken,
    LethraFalseToken,
    LethraReentrantToken
} from "./LethraMocks.sol";

contract LethraSealedDeskTest is LethraBase {
    function setUp() public {
        vm.warp(1_800_000_000);
        setUpBase();
    }

    // ---------------------------------------------------------------- post

    function test_post_escrowsCoverAndStoresOnlyHashes() public {
        uint256 aliceWeth = weth.balanceOf(alice);
        (uint256 id,,) = postSell();
        assertEq(id, 1);
        LethraSealedDesk.Order memory o = desk.getOrder(id);
        assertEq(o.owner, alice);
        assertEq(o.baseCover, 12 * E18);
        assertEq(o.quoteCover, 1_000 * 1e6);
        assertEq(o.baseUnit, 1e18);
        assertTrue(o.open);
        assertEq(weth.balanceOf(address(desk)), 12 * E18);
        assertEq(usdg.balanceOf(address(desk)), 1_000 * 1e6);
        assertEq(weth.balanceOf(alice), aliceWeth - 12 * E18);
        assertEq(desk.escrowed(address(weth)), 12 * E18);
        assertEq(desk.escrowed(address(usdg)), 1_000 * 1e6);
    }

    function test_post_refusals() public {
        uint64 exp = uint64(block.timestamp + 1 days);
        bytes32 root = keccak256("r");
        assertEq(desk.checkPost(alice, address(weth), address(weth), 1, 0, root, exp) & desk.R_SAME_TOKEN(), desk.R_SAME_TOKEN());
        assertEq(desk.checkPost(alice, address(0xdead), address(usdg), 1, 0, root, exp) & desk.R_NOT_TOKEN(), desk.R_NOT_TOKEN());
        assertEq(desk.checkPost(alice, address(weth), address(usdg), 0, 0, root, exp), desk.R_ZERO_COVER());
        assertEq(desk.checkPost(alice, address(weth), address(usdg), 1, 0, bytes32(0), exp), desk.R_ZERO_ROOT());
        assertEq(desk.checkPost(alice, address(weth), address(usdg), 1, 0, root, uint64(block.timestamp)), desk.R_BAD_EXPIRY());
        assertEq(
            desk.checkPost(alice, address(weth), address(usdg), 1, 0, root, uint64(block.timestamp + 91 days)), desk.R_BAD_EXPIRY()
        );
        assertEq(desk.checkPost(alice, address(weth), address(usdg), 1, 0, root, exp), 0);
        assertEq(desk.checkPost(address(0x1234), address(weth), address(usdg), 1, 0, root, exp), desk.R_OWNER_FUNDS() | desk.R_OWNER_ALLOWANCE());
        assertEq(
            desk.checkPost(alice, address(weth), address(usdg), uint256(type(uint128).max) + 1, 0, root, exp) & desk.R_TOO_LARGE(),
            desk.R_TOO_LARGE()
        );

        uint256 rz = desk.R_ZERO_COVER();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(LethraSealedDesk.Refused.selector, rz));
        desk.post(address(weth), address(usdg), 0, 0, root, bytes32(0), exp);
    }

    function test_post_rootCanBeUsedOnce() public {
        (uint256 id,,) = postSell();
        LethraSealedDesk.Order memory o = desk.getOrder(id);
        uint256 ru = desk.R_ROOT_USED();
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(LethraSealedDesk.Refused.selector, ru));
        desk.post(address(weth), address(usdg), 1 * E18, 0, o.root, bytes32(0), uint64(block.timestamp + 1 days));
    }

    // ---------------------------------------------------------------- fill (sell slices)

    function test_fill_sellSlice_partialThenFull() public {
        (uint256 id, LethraSliceMath.Slice[] memory s, bytes32[] memory l) = postSell();
        uint256 aliceUsd = usdg.balanceOf(alice);
        uint256 carolWeth = weth.balanceOf(carol);

        vm.prank(carol);
        uint256 q = desk.fill(id, s[1], proofOf(l, 1), 1 * E18);
        assertEq(q, 3_000 * 1e6);
        assertEq(usdg.balanceOf(alice), aliceUsd + 3_000 * 1e6);
        assertEq(weth.balanceOf(carol), carolWeth + 1 * E18);
        assertEq(desk.filledOf(id, l[1]), 1 * E18);
        assertEq(desk.getOrder(id).baseCover, 11 * E18);

        vm.prank(carol);
        desk.fill(id, s[1], proofOf(l, 1), 4 * E18);
        assertEq(desk.filledOf(id, l[1]), 5 * E18);
        assertEq(desk.getOrder(id).fills, 2);

        // The slice is used up.
        (uint256 r,) = desk.checkFill(id, s[1], proofOf(l, 1), 1, carol);
        uint256 over = desk.R_OVER_SLICE();
        assertEq(r, over);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(LethraSealedDesk.Refused.selector, over));
        desk.fill(id, s[1], proofOf(l, 1), 1);
    }

    function test_fill_emitsOnlyTheSlice() public {
        (uint256 id, LethraSliceMath.Slice[] memory s, bytes32[] memory l) = postSell();
        vm.expectEmit(true, true, true, true, address(desk));
        emit LethraSealedDesk.Filled(id, carol, l[0], 1, 0, 2 * E18, px(3_000), 6_000 * 1e6, 2 * E18, 2 * E18);
        vm.prank(carol);
        desk.fill(id, s[0], proofOf(l, 0), 2 * E18);
    }

    function test_fill_namedTakerOnly() public {
        (uint256 id, LethraSliceMath.Slice[] memory s, bytes32[] memory l) = postSell();
        uint256 wt = desk.R_WRONG_TAKER();
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(LethraSealedDesk.Refused.selector, wt));
        desk.fill(id, s[2], proofOf(l, 2), 1 * E18);
        vm.prank(bob);
        desk.fill(id, s[2], proofOf(l, 2), 3 * E18);
        assertEq(desk.filledOf(id, l[2]), 3 * E18);
    }

    function test_fill_badProof_alteredPrice_alteredAmount() public {
        (uint256 id, LethraSliceMath.Slice[] memory s, bytes32[] memory l) = postSell();
        LethraSliceMath.Slice memory cheaper = s[0];
        cheaper.price = px(1);
        (uint256 r,) = desk.checkFill(id, cheaper, proofOf(l, 0), 1 * E18, carol);
        assertEq(r & desk.R_BAD_PROOF(), desk.R_BAD_PROOF());
        LethraSliceMath.Slice memory bigger = s[0];
        bigger.amount = 100 * E18;
        (r,) = desk.checkFill(id, bigger, proofOf(l, 0), 1 * E18, carol);
        assertEq(r & desk.R_BAD_PROOF(), desk.R_BAD_PROOF());
        // Right slice, wrong proof.
        (r,) = desk.checkFill(id, s[0], proofOf(l, 1), 1 * E18, carol);
        assertEq(r & desk.R_BAD_PROOF(), desk.R_BAD_PROOF());
        // A padding leaf cannot be filled: nobody knows a slice that hashes to it.
        vm.prank(carol);
        vm.expectRevert();
        desk.fill(id, cheaper, proofOf(l, 0), 1 * E18);
    }

    function test_fill_sliceOfAnotherOrderRefused() public {
        (, LethraSliceMath.Slice[] memory s, bytes32[] memory l) = postSell();
        // Bob posts his own order with a different root.
        LethraSliceMath.Slice[] memory s2 = new LethraSliceMath.Slice[](1);
        s2[0] = slice(0, 1 * E18, px(1), address(0), 99);
        bytes32[] memory l2 = leaves(s2, 8);
        vm.prank(bob);
        uint256 id2 = desk.post(address(weth), address(usdg), 5 * E18, 0, rootOf(l2), bytes32(0), uint64(block.timestamp + 1 days));
        (uint256 r,) = desk.checkFill(id2, s[0], proofOf(l, 0), 1 * E18, carol);
        assertEq(r & desk.R_BAD_PROOF(), desk.R_BAD_PROOF());
    }

    function test_fill_expiredAndCancelledAndSelf() public {
        (uint256 id, LethraSliceMath.Slice[] memory s, bytes32[] memory l) = postSell();
        (uint256 r,) = desk.checkFill(id, s[0], proofOf(l, 0), 1 * E18, alice);
        assertEq(r, desk.R_SELF_FILL());
        vm.warp(block.timestamp + 1 days);
        (r,) = desk.checkFill(id, s[0], proofOf(l, 0), 1 * E18, carol);
        assertEq(r, desk.R_EXPIRED());
        vm.prank(alice);
        desk.cancel(id);
        (r,) = desk.checkFill(id, s[0], proofOf(l, 0), 1 * E18, carol);
        assertEq(r & desk.R_CLOSED(), desk.R_CLOSED());
        (r,) = desk.checkFill(99, s[0], proofOf(l, 0), 1 * E18, carol);
        assertEq(r, desk.R_NOT_FOUND());
    }

    function test_fill_overCoverRefused() public {
        // Cover 1 WETH but a slice of 5: only 1 can ever leave.
        LethraSliceMath.Slice[] memory s = new LethraSliceMath.Slice[](1);
        s[0] = slice(0, 5 * E18, px(3_000), address(0), 1);
        bytes32[] memory l = leaves(s, 1);
        vm.prank(alice);
        uint256 id = desk.post(address(weth), address(usdg), 1 * E18, 0, rootOf(l), bytes32(0), uint64(block.timestamp + 1 days));
        (uint256 r,) = desk.checkFill(id, s[0], proofOf(l, 0), 2 * E18, carol);
        assertEq(r, desk.R_OVER_COVER());
        vm.prank(carol);
        desk.fill(id, s[0], proofOf(l, 0), 1 * E18);
        assertEq(desk.getOrder(id).baseCover, 0);
    }

    function test_fill_takerFundsAndAllowanceReported() public {
        (uint256 id, LethraSliceMath.Slice[] memory s, bytes32[] memory l) = postSell();
        address dave = address(0xDA7E);
        (uint256 r,) = desk.checkFill(id, s[0], proofOf(l, 0), 1 * E18, dave);
        assertEq(r, desk.R_TAKER_FUNDS() | desk.R_TAKER_ALLOWANCE());
    }

    function test_fill_dustRefused() public {
        // 1 wei of WETH at 3,000 USDG is 3e-15 USDG: rounds to 0 for a buy, so refused.
        LethraSliceMath.Slice[] memory s = new LethraSliceMath.Slice[](1);
        s[0] = slice(1, 10 * E18, px(3_000), address(0), 1);
        bytes32[] memory l = leaves(s, 1);
        vm.prank(alice);
        uint256 id = desk.post(address(weth), address(usdg), 0, 40_000 * 1e6, rootOf(l), bytes32(0), uint64(block.timestamp + 1 days));
        (uint256 r,) = desk.checkFill(id, s[0], proofOf(l, 0), 1, carol);
        assertEq(r, desk.R_DUST());
    }

    // ---------------------------------------------------------------- fill (buy slices)

    function test_fill_buySlice() public {
        LethraSliceMath.Slice[] memory s = new LethraSliceMath.Slice[](2);
        s[0] = slice(1, 4 * E18, px(2_500), address(0), 1);
        s[1] = slice(1, 6 * E18, px(2_400), address(0), 2);
        bytes32[] memory l = leaves(s, 3);
        vm.prank(alice);
        uint256 id = desk.post(address(weth), address(usdg), 2 * E18, 30_000 * 1e6, rootOf(l), bytes32(0), uint64(block.timestamp + 1 days));
        uint256 aliceWeth = weth.balanceOf(alice);
        uint256 carolUsd = usdg.balanceOf(carol);
        vm.prank(carol);
        uint256 q = desk.fill(id, s[1], proofOf(l, 1), 1.5e18);
        assertEq(q, 3_600 * 1e6);
        assertEq(weth.balanceOf(alice), aliceWeth + 1.5e18);
        assertEq(usdg.balanceOf(carol), carolUsd + 3_600 * 1e6);
        assertEq(desk.getOrder(id).quoteCover, 30_000 * 1e6 - 3_600 * 1e6);
        assertEq(desk.escrowed(address(usdg)), 30_000 * 1e6 - 3_600 * 1e6);
    }

    function test_quoteRoundsInTradersFavour() public pure {
        // One unit of a 0-decimal base at 1.5 raw quote units: 1.5 rounds up when the owner receives, down when it pays.
        assertEq(LethraSliceMath.quoteFor(1, 1.5e18, 1, true), 2);
        assertEq(LethraSliceMath.quoteFor(1, 1.5e18, 1, false), 1);
        // Exact amounts are not rounded.
        assertEq(LethraSliceMath.quoteFor(2 * 1e18, 3_000 * 1e6 * 1e18, 1e18, true), 6_000 * 1e6);
    }

    function test_mulDivLargeProducts() public pure {
        // 18-decimal quote at 1e9 per base: price 1e9 * 1e18 * 1e18 = 1e45 (> 2^128), amount 1e30.
        uint256 q = LethraSliceMath.quoteFor(1e30, 1e45, 1e18, false);
        assertEq(q, 1e39);
    }

    // ---------------------------------------------------------------- cancel

    function test_cancel_returnsAllRemainingCover() public {
        (uint256 id, LethraSliceMath.Slice[] memory s, bytes32[] memory l) = postSell();
        vm.prank(carol);
        desk.fill(id, s[0], proofOf(l, 0), 2 * E18);
        uint256 w = weth.balanceOf(alice);
        uint256 u = usdg.balanceOf(alice);
        vm.prank(alice);
        desk.cancel(id);
        assertEq(weth.balanceOf(alice), w + 10 * E18);
        assertEq(usdg.balanceOf(alice), u + 1_000 * 1e6);
        assertEq(desk.escrowed(address(weth)), 0);
        assertEq(desk.escrowed(address(usdg)), 0);
        assertEq(weth.balanceOf(address(desk)), 0);
        assertFalse(desk.getOrder(id).open);
        uint256 rc = desk.R_CLOSED();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(LethraSealedDesk.Refused.selector, rc));
        desk.cancel(id);
    }

    function test_cancel_nobodyElse() public {
        (uint256 id,,) = postSell();
        address[3] memory others = [bob, carol, address(this)];
        uint256 no = desk.R_NOT_OWNER();
        for (uint256 i = 0; i < 3; i++) {
            vm.prank(others[i]);
            vm.expectRevert(abi.encodeWithSelector(LethraSealedDesk.Refused.selector, no));
            desk.cancel(id);
        }
    }

    function test_cancel_afterExpiry() public {
        (uint256 id,,) = postSell();
        vm.warp(block.timestamp + 30 days);
        vm.prank(alice);
        desk.cancel(id);
        assertEq(desk.escrowed(address(weth)), 0);
    }

    // ---------------------------------------------------------------- terms

    function test_termsMatch() public {
        (uint256 id,,) = postSell();
        assertTrue(desk.termsMatch(id, 0, 10 * E18, px(3_000), bytes32("terms-salt")));
        assertFalse(desk.termsMatch(id, 0, 9 * E18, px(3_000), bytes32("terms-salt")));
        assertFalse(desk.termsMatch(id, 1, 10 * E18, px(3_000), bytes32("terms-salt")));
        assertFalse(desk.termsMatch(id, 0, 10 * E18, px(3_000), bytes32("other")));
    }

    function test_leafParityWithLibrary() public view {
        LethraSliceMath.Slice memory s = slice(0, 2 * E18, px(3_000), bob, 1);
        assertEq(desk.leafOf(s), LethraSliceMath.leafOf(s));
    }

    // ---------------------------------------------------------------- hostile tokens

    function test_feeOnTransferRefusedAtPost() public {
        LethraFeeToken fee = new LethraFeeToken();
        fee.mint(alice, 100 * E18);
        vm.prank(alice);
        fee.approve(address(desk), type(uint256).max);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(LethraSealedDesk.NotExact.selector, address(fee), 10 * E18, 9.9e18));
        desk.post(address(fee), address(usdg), 10 * E18, 0, keccak256("f"), bytes32(0), uint64(block.timestamp + 1 days));
    }

    function test_feeOnTransferRefusedAtFill() public {
        // Quote is a fee token with no quote cover: posting works, but a sell fill pulls quote from the taker and is refused.
        LethraFeeToken fee = new LethraFeeToken();
        fee.mint(carol, 100_000 * E18);
        vm.prank(carol);
        fee.approve(address(desk), type(uint256).max);
        LethraSliceMath.Slice[] memory s = new LethraSliceMath.Slice[](1);
        s[0] = slice(0, 1 * E18, 100 * E18 * E18, address(0), 1); // 100 FEE (18 decimals) per WETH
        bytes32[] memory l = leaves(s, 1);
        vm.prank(alice);
        uint256 id = desk.post(address(weth), address(fee), 1 * E18, 0, rootOf(l), bytes32(0), uint64(block.timestamp + 1 days));
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(LethraSealedDesk.NotExact.selector, address(fee), 100 * E18, 99 * E18));
        desk.fill(id, s[0], proofOf(l, 0), 1 * E18);
        // Nothing moved; escrow intact.
        assertEq(desk.escrowed(address(weth)), 1 * E18);
    }

    function test_noReturnTokenWorks() public {
        LethraNoReturnToken usdt = new LethraNoReturnToken();
        usdt.mint(alice, 1_000_000 * 1e6);
        usdt.mint(carol, 1_000_000 * 1e6);
        vm.prank(alice);
        usdt.approve(address(desk), type(uint256).max);
        vm.prank(carol);
        usdt.approve(address(desk), type(uint256).max);
        LethraSliceMath.Slice[] memory s = new LethraSliceMath.Slice[](1);
        s[0] = slice(1, 1 * E18, px(2_000), address(0), 1);
        bytes32[] memory l = leaves(s, 1);
        vm.prank(alice);
        uint256 id = desk.post(address(weth), address(usdt), 0, 5_000 * 1e6, rootOf(l), bytes32(0), uint64(block.timestamp + 1 days));
        vm.prank(carol);
        desk.fill(id, s[0], proofOf(l, 0), 1 * E18);
        assertEq(usdt.balanceOf(carol), 1_000_000 * 1e6 + 2_000 * 1e6);
        assertEq(usdt.decimals(), 6);
        vm.prank(alice);
        desk.cancel(id);
        assertEq(usdt.balanceOf(alice), 1_000_000 * 1e6 - 2_000 * 1e6);
    }

    function test_falseReturningTokenRefused() public {
        LethraFalseToken f = new LethraFalseToken();
        f.mint(alice, 100 * E18);
        vm.prank(alice);
        f.approve(address(desk), type(uint256).max);
        f.setFailing(true);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(LethraSealedDesk.TransferFailed.selector, address(f)));
        desk.post(address(f), address(usdg), 1 * E18, 0, keccak256("x"), bytes32(0), uint64(block.timestamp + 1 days));
    }

    function test_reentrancyBlocked() public {
        LethraReentrantToken re = new LethraReentrantToken();
        re.mint(alice, 100 * E18);
        vm.prank(alice);
        re.approve(address(desk), type(uint256).max);
        LethraSliceMath.Slice[] memory s = new LethraSliceMath.Slice[](1);
        s[0] = slice(0, 1 * E18, px(1), address(0), 1);
        bytes32[] memory l = leaves(s, 1);
        vm.prank(alice);
        uint256 id = desk.post(address(re), address(usdg), 5 * E18, 0, rootOf(l), bytes32(0), uint64(block.timestamp + 1 days));
        // When the desk pushes base to the taker, the token tries to cancel the order from inside the transfer.
        re.arm(address(desk), id);
        vm.prank(carol);
        desk.fill(id, s[0], proofOf(l, 0), 1 * E18);
        assertFalse(re.reentered());
        assertEq(bytes4(re.lastError()), LethraSealedDesk.Reentrant.selector);
        assertEq(desk.getOrder(id).baseCover, 4 * E18);
        assertTrue(desk.getOrder(id).open);
    }

    function test_coverInOneTokenRevealsSide_bothTokensAllowed() public {
        // Posting with both covers is how the side stays hidden; posting with one cover is allowed too.
        LethraSliceMath.Slice[] memory s = new LethraSliceMath.Slice[](1);
        s[0] = slice(0, 1 * E18, px(1), address(0), 1);
        bytes32[] memory l = leaves(s, 1);
        vm.prank(alice);
        uint256 id = desk.post(address(weth), address(usdg), 1 * E18, 0, rootOf(l), bytes32(0), uint64(block.timestamp + 1 days));
        assertEq(desk.getOrder(id).quoteCover, 0);
    }

    // ---------------------------------------------------------------- fuzz

    function testFuzz_fillNeverMovesMoreThanCoverOrSlice(uint96 cover, uint96 sliceAmt, uint96 a1, uint96 a2, uint64 priceUsd)
        public
    {
        cover = uint96(bound(cover, 1, 500 * E18));
        sliceAmt = uint96(bound(sliceAmt, 1, 500 * E18));
        uint256 price = px(bound(priceUsd, 1, 100_000));
        LethraSliceMath.Slice[] memory s = new LethraSliceMath.Slice[](1);
        s[0] = slice(0, sliceAmt, price, address(0), 1);
        bytes32[] memory l = leaves(s, 5);
        vm.prank(alice);
        uint256 id = desk.post(address(weth), address(usdg), cover, 0, rootOf(l), bytes32(0), uint64(block.timestamp + 1 days));
        uint96[2] memory as_ = [a1, a2];
        uint256 moved;
        for (uint256 i = 0; i < 2; i++) {
            uint256 amt = bound(as_[i], 0, 600 * E18);
            (uint256 r,) = desk.checkFill(id, s[0], proofOf(l, 0), amt, carol);
            vm.prank(carol);
            if (r == 0) {
                desk.fill(id, s[0], proofOf(l, 0), amt);
                moved += amt;
            } else {
                vm.expectRevert(abi.encodeWithSelector(LethraSealedDesk.Refused.selector, r));
                desk.fill(id, s[0], proofOf(l, 0), amt);
            }
        }
        assertLe(moved, cover);
        assertLe(moved, sliceAmt);
        assertEq(desk.getOrder(id).baseCover, cover - moved);
        assertEq(weth.balanceOf(address(desk)), cover - moved);
    }

    function testFuzz_quoteForRounding(uint128 amount, uint128 price, uint8 dec) public pure {
        dec = uint8(bound(dec, 0, 30));
        amount = uint128(bound(amount, 0, type(uint120).max)); // keeps up * unit * 1e18 inside 256 bits for the check below
        uint256 unit = 10 ** uint256(dec);
        uint256 down = LethraSliceMath.quoteFor(amount, price, unit, false);
        uint256 up = LethraSliceMath.quoteFor(amount, price, unit, true);
        assertLe(down, up);
        assertLe(up - down, 1);
        assertLe(down * unit * 1e18, uint256(amount) * price);
        assertGe(up * unit * 1e18, uint256(amount) * price);
    }

    function testFuzz_proofOfAnyIndex(uint8 idx, uint256 seed) public pure {
        idx = uint8(bound(idx, 0, 7));
        seed = bound(seed, 0, 1e30);
        LethraSliceMath.Slice[] memory s = new LethraSliceMath.Slice[](8);
        for (uint256 i = 0; i < 8; i++) s[i] = slice(uint8(i % 2), (i + 1) * 1e18, (seed % 1e30) + i, address(0), seed + i);
        bytes32[] memory l = leaves(s, seed);
        assertTrue(LethraSliceMath.verify(proofOf(l, idx), rootOf(l), l[idx]));
        // A node can never pass as a leaf.
        bytes32 node = LethraSliceMath.nodeOf(l[0], l[1]);
        bytes32[] memory up = new bytes32[](2);
        up[0] = proofOf(l, 0)[1];
        up[1] = proofOf(l, 0)[2];
        assertTrue(LethraSliceMath.verify(up, rootOf(l), node)); // that is how trees work ...
        assertTrue(node != l[0] && node != l[1]); // ... but the 0x00/0x01 prefixes keep node and leaf hashes apart.
    }
}
