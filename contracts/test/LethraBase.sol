// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {LethraSealedDesk} from "../src/LethraSealedDesk.sol";
import {LethraSliceMath} from "../src/LethraSliceMath.sol";
import {LethraTestToken} from "./LethraMocks.sol";

/// Shared helpers: an 8-leaf tree (real slices first, random padding after) and its proofs.
abstract contract LethraBase is Test {
    LethraSealedDesk internal desk;
    LethraTestToken internal weth; // base, 18 decimals
    LethraTestToken internal usdg; // quote, 6 decimals

    address internal alice = address(0xA11CE);
    address internal bob = address(0xB0B);
    address internal carol = address(0xCA401);

    uint256 internal constant E18 = 1e18;

    /// On-chain price of `usd` USDG (6 decimals) per whole base token.
    function px(uint256 usd) internal pure returns (uint256) {
        return usd * 1e6 * 1e18;
    }

    function setUpBase() internal {
        desk = new LethraSealedDesk();
        weth = new LethraTestToken("Wrapped Ether", "WETH", 18);
        usdg = new LethraTestToken("Dollar", "USDG", 6);
        address[3] memory who = [alice, bob, carol];
        for (uint256 i = 0; i < 3; i++) {
            weth.mint(who[i], 1_000 * E18);
            usdg.mint(who[i], 10_000_000 * 1e6);
            vm.startPrank(who[i]);
            weth.approve(address(desk), type(uint256).max);
            usdg.approve(address(desk), type(uint256).max);
            vm.stopPrank();
        }
    }

    function slice(uint8 side, uint256 amount, uint256 price, address taker, uint256 n)
        internal
        pure
        returns (LethraSliceMath.Slice memory)
    {
        return LethraSliceMath.Slice(side, amount, price, taker, keccak256(abi.encode("salt", n)));
    }

    /// Leaves of up to 8 slices, padded with random hashes to exactly 8.
    function leaves(LethraSliceMath.Slice[] memory s, uint256 padSeed) internal pure returns (bytes32[] memory l) {
        l = new bytes32[](8);
        for (uint256 i = 0; i < 8; i++) {
            l[i] = i < s.length
                ? LethraSliceMath.leafOf(s[i])
                : keccak256(abi.encodePacked(bytes1(0x00), keccak256(abi.encode("pad", padSeed, i))));
        }
    }

    function rootOf(bytes32[] memory l) internal pure returns (bytes32) {
        bytes32[] memory level = l;
        while (level.length > 1) {
            bytes32[] memory next = new bytes32[](level.length / 2);
            for (uint256 i = 0; i < next.length; i++) next[i] = LethraSliceMath.nodeOf(level[2 * i], level[2 * i + 1]);
            level = next;
        }
        return level[0];
    }

    function proofOf(bytes32[] memory l, uint256 index) internal pure returns (bytes32[] memory p) {
        p = new bytes32[](3);
        bytes32[] memory level = l;
        uint256 idx = index;
        for (uint256 d = 0; d < 3; d++) {
            p[d] = level[idx ^ 1];
            bytes32[] memory next = new bytes32[](level.length / 2);
            for (uint256 i = 0; i < next.length; i++) next[i] = LethraSliceMath.nodeOf(level[2 * i], level[2 * i + 1]);
            level = next;
            idx >>= 1;
        }
    }

    /// Alice posts a sell order of 10 WETH at 3,000 USDG in three slices (2, 5, 3), covering 12 WETH and 1,000 USDG
    /// (so the side and the exact size stay hidden).
    function postSell() internal returns (uint256 id, LethraSliceMath.Slice[] memory s, bytes32[] memory l) {
        s = new LethraSliceMath.Slice[](3);
        s[0] = slice(0, 2 * E18, px(3_000), address(0), 1);
        s[1] = slice(0, 5 * E18, px(3_000), address(0), 2);
        s[2] = slice(0, 3 * E18, px(3_000), bob, 3);
        l = leaves(s, 7);
        bytes32 root = rootOf(l);
        bytes32 terms = LethraSliceMath.termsHash(0, 10 * E18, px(3_000), root, bytes32("terms-salt"));
        vm.prank(alice);
        id = desk.post(address(weth), address(usdg), 12 * E18, 1_000 * 1e6, root, terms, uint64(block.timestamp + 1 days));
    }
}
