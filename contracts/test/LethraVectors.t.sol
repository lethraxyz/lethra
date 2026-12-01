// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, console2} from "forge-std/Test.sol";
import {LethraSliceMath} from "../src/LethraSliceMath.sol";

/// Fixed vectors shared with src/lib/desk/slices.test.ts: the browser must hash exactly like the contract.
contract LethraVectorsTest is Test {
    function test_vectors() public pure {
        LethraSliceMath.Slice memory s =
            LethraSliceMath.Slice(0, 1.5 ether, 3_000e6 * 1e18, address(0x00000000000000000000000000000000000000B0), bytes32(uint256(7)));
        bytes32 leaf = LethraSliceMath.leafOf(s);
        bytes32 pad = keccak256(abi.encodePacked(bytes1(0x00), bytes32(uint256(9))));
        bytes32 node = LethraSliceMath.nodeOf(leaf, pad);
        bytes32 terms = LethraSliceMath.termsHash(0, 2 ether, 3_000e6 * 1e18, node, bytes32(uint256(11)));
        console2.logBytes32(leaf);
        console2.logBytes32(pad);
        console2.logBytes32(node);
        console2.logBytes32(terms);
        console2.logBytes32(LethraSliceMath.TERMS_TAG);
        assertEq(leaf, 0xed8cfde699a623bc4c6d00b7beccd19ad8134af8e606353c3b1fc984e0b038c9);
        assertEq(pad, 0xc65ef741b181e6bef6103ce45dd2741d0623aeaa8074442a4a82f6fb5af76e1a);
        assertEq(node, 0xca4c369ef9eeefa2f6145d2304f329fb0f6d5ed4df952167d51c39c71dae4c19);
        assertEq(terms, 0xf6ccf9674c2557b28a10d3b672502021d6f9cd7cd141ed9c9e31c0cb979559c0);
    }
}
