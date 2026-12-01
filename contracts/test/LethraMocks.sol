// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// Plain ERC-20 used by the tests (configurable decimals).
contract LethraTestToken {
    string public name;
    string public symbol;
    uint8 public decimals;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    constructor(string memory n, string memory s, uint8 d) {
        name = n;
        symbol = s;
        decimals = d;
    }

    function mint(address to, uint256 v) external {
        balanceOf[to] += v;
        totalSupply += v;
        emit Transfer(address(0), to, v);
    }

    function approve(address s, uint256 v) external returns (bool) {
        allowance[msg.sender][s] = v;
        emit Approval(msg.sender, s, v);
        return true;
    }

    function transfer(address to, uint256 v) external virtual returns (bool) {
        _move(msg.sender, to, v);
        return true;
    }

    function transferFrom(address f, address to, uint256 v) external virtual returns (bool) {
        _spend(f, v);
        _move(f, to, v);
        return true;
    }

    function _spend(address f, uint256 v) internal {
        uint256 a = allowance[f][msg.sender];
        require(a >= v, "allowance");
        if (a != type(uint256).max) allowance[f][msg.sender] = a - v;
    }

    function _move(address f, address t, uint256 v) internal virtual {
        require(balanceOf[f] >= v, "balance");
        balanceOf[f] -= v;
        balanceOf[t] += v;
        emit Transfer(f, t, v);
    }
}

/// Takes 1% of every transfer.
contract LethraFeeToken is LethraTestToken {
    constructor() LethraTestToken("Fee", "FEE", 18) {}

    function _move(address f, address t, uint256 v) internal override {
        require(balanceOf[f] >= v, "balance");
        uint256 fee = v / 100;
        balanceOf[f] -= v;
        balanceOf[t] += v - fee;
        totalSupply -= fee;
        emit Transfer(f, t, v - fee);
    }
}

/// USDT style: transfer and transferFrom return nothing.
contract LethraNoReturnToken {
    uint8 public decimals = 6;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 v) external {
        balanceOf[to] += v;
    }

    function approve(address s, uint256 v) external {
        allowance[msg.sender][s] = v;
    }

    function transfer(address to, uint256 v) external {
        require(balanceOf[msg.sender] >= v, "balance");
        balanceOf[msg.sender] -= v;
        balanceOf[to] += v;
    }

    function transferFrom(address f, address to, uint256 v) external {
        require(allowance[f][msg.sender] >= v && balanceOf[f] >= v, "nope");
        allowance[f][msg.sender] -= v;
        balanceOf[f] -= v;
        balanceOf[to] += v;
    }
}

/// Returns false instead of reverting (and moves nothing).
contract LethraFalseToken is LethraTestToken {
    bool public failing;

    constructor() LethraTestToken("False", "FALSE", 18) {}

    function setFailing(bool f) external {
        failing = f;
    }

    function transfer(address to, uint256 v) external override returns (bool) {
        if (failing) return false;
        _move(msg.sender, to, v);
        return true;
    }

    function transferFrom(address f, address to, uint256 v) external override returns (bool) {
        if (failing) return false;
        _spend(f, v);
        _move(f, to, v);
        return true;
    }
}

interface ILethraDeskHook {
    function cancel(uint256 id) external;
}

/// Calls back into the desk while a transfer is in flight.
contract LethraReentrantToken is LethraTestToken {
    address public target;
    uint256 public targetId;
    bool public armed;
    bool public reentered;
    bytes public lastError;

    constructor() LethraTestToken("Re", "RE", 18) {}

    function arm(address t, uint256 id) external {
        target = t;
        targetId = id;
        armed = true;
    }

    function _move(address f, address t, uint256 v) internal override {
        super._move(f, t, v);
        if (armed) {
            armed = false;
            try ILethraDeskHook(target).cancel(targetId) {
                reentered = true;
            } catch (bytes memory e) {
                lastError = e;
            }
        }
    }
}
