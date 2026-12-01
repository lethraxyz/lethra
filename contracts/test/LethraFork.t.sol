// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {LethraSealedDesk} from "../src/LethraSealedDesk.sol";
import {LethraSliceMath} from "../src/LethraSliceMath.sol";

interface IForkERC20 {
    function balanceOf(address) external view returns (uint256);
    function approve(address, uint256) external returns (bool);
    function decimals() external view returns (uint8);
}

/// Runs only against a Robinhood Chain fork:
///   forge test --match-contract Fork --fork-url http://127.0.0.1:<relay> --evm-version cancun
/// Uses the real WETH (18 decimals) and USDG (6 decimals, ERC-1967 proxy) contracts on chain 4663.
contract LethraForkTest is Test {
    address constant WETH = 0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73;
    address constant USDG = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;

    LethraSealedDesk desk;
    address alice = address(0xA11CE);
    address carol = address(0xCA401);

    function setUp() public {
        if (block.chainid != 4663) return;
        desk = new LethraSealedDesk();
        deal(WETH, alice, 5 ether);
        deal(USDG, alice, 20_000e6);
        deal(USDG, carol, 20_000e6);
        vm.prank(alice);
        IForkERC20(WETH).approve(address(desk), type(uint256).max);
        vm.prank(alice);
        IForkERC20(USDG).approve(address(desk), type(uint256).max);
        vm.prank(carol);
        IForkERC20(USDG).approve(address(desk), type(uint256).max);
    }

    function _tree(LethraSliceMath.Slice memory s) internal pure returns (bytes32 root, bytes32[] memory proof) {
        bytes32 l0 = LethraSliceMath.leafOf(s);
        bytes32 p1 = keccak256("pad1");
        bytes32 p23 = LethraSliceMath.nodeOf(keccak256("pad2"), keccak256("pad3"));
        root = LethraSliceMath.nodeOf(LethraSliceMath.nodeOf(l0, p1), p23);
        proof = new bytes32[](2);
        proof[0] = p1;
        proof[1] = p23;
    }

    function test_fork_realTokens_postFillCancel() public {
        if (block.chainid != 4663) return;
        assertEq(IForkERC20(USDG).decimals(), 6);
        LethraSliceMath.Slice memory s = LethraSliceMath.Slice(0, 1 ether, 3_000e6 * 1e18, address(0), keccak256("s")); // 1 WETH at 3,000 USDG: 3_000e6 * 1e18
        (bytes32 root, bytes32[] memory proof) = _tree(s);
        vm.prank(alice);
        uint256 g0 = gasleft();
        uint256 id = desk.post(WETH, USDG, 2 ether, 500e6, root, keccak256("terms"), uint64(block.timestamp + 1 days));
        emit log_named_uint("post gas", g0 - gasleft());
        assertEq(IForkERC20(WETH).balanceOf(address(desk)), 2 ether);
        assertEq(IForkERC20(USDG).balanceOf(address(desk)), 500e6);

        uint256 aliceUsd = IForkERC20(USDG).balanceOf(alice);
        vm.prank(carol);
        g0 = gasleft();
        uint256 q = desk.fill(id, s, proof, 0.4 ether);
        emit log_named_uint("fill gas", g0 - gasleft());
        assertEq(q, 1_200e6);
        assertEq(IForkERC20(USDG).balanceOf(alice), aliceUsd + 1_200e6);
        assertEq(IForkERC20(WETH).balanceOf(carol), 0.4 ether);

        vm.prank(alice);
        desk.cancel(id);
        assertEq(IForkERC20(WETH).balanceOf(address(desk)), 0);
        assertEq(IForkERC20(USDG).balanceOf(address(desk)), 0);
        assertEq(desk.escrowed(WETH), 0);
        assertEq(desk.escrowed(USDG), 0);
    }

    function test_fork_checkPostOnRealTokens() public {
        if (block.chainid != 4663) return;
        uint64 exp = uint64(block.timestamp + 1 days);
        assertEq(desk.checkPost(alice, WETH, USDG, 1 ether, 0, keccak256("r"), exp), 0);
        // A wallet with nothing and no approval: both reasons reported before any wallet opens.
        assertEq(
            desk.checkPost(address(0xBEEF), WETH, USDG, 1 ether, 0, keccak256("r"), exp),
            desk.R_OWNER_FUNDS() | desk.R_OWNER_ALLOWANCE()
        );
    }
}
