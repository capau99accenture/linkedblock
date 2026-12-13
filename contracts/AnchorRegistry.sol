// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * ProofCareer — AnchorRegistry (OPTIONAL, NOT USED BY THE DEMO)
 *
 * Minimal registry for Merkle roots of credential commitment batches on a permissioned
 * Hyperledger Besu (QBFT) network. It stores ONLY:
 *   - a 32-byte batch root (no personal data, no credential content),
 *   - the batch size, the anchoring account and the block timestamp.
 *
 * Personal data, evidence, credential payloads and per-credential nonces stay off-chain.
 * Erasure is handled off-chain by deleting the nonce/Merkle path that links a person to a root.
 *
 * This contract has not been audited. Do not deploy it to production as-is.
 */
contract AnchorRegistry {
    struct Anchor {
        uint64 anchoredAt;
        uint32 leafCount;
        address anchoredBy;
    }

    address public owner;
    mapping(address => bool) public anchorers;
    mapping(bytes32 => Anchor) private anchors;

    event AnchorerSet(address indexed account, bool allowed);
    event RootAnchored(bytes32 indexed root, uint32 leafCount, address indexed anchoredBy, uint64 anchoredAt);

    error NotOwner();
    error NotAnchorer();
    error AlreadyAnchored(bytes32 root);
    error EmptyBatch();

    constructor() {
        owner = msg.sender;
        anchorers[msg.sender] = true;
        emit AnchorerSet(msg.sender, true);
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    function setAnchorer(address account, bool allowed) external onlyOwner {
        anchorers[account] = allowed;
        emit AnchorerSet(account, allowed);
    }

    /// Idempotency is enforced on-chain: a root can be anchored once.
    function anchor(bytes32 root, uint32 leafCount) external {
        if (!anchorers[msg.sender]) revert NotAnchorer();
        if (leafCount == 0) revert EmptyBatch();
        if (anchors[root].anchoredAt != 0) revert AlreadyAnchored(root);
        anchors[root] = Anchor({ anchoredAt: uint64(block.timestamp), leafCount: leafCount, anchoredBy: msg.sender });
        emit RootAnchored(root, leafCount, msg.sender, uint64(block.timestamp));
    }

    function getAnchor(bytes32 root) external view returns (bool exists, uint64 anchoredAt, uint32 leafCount, address anchoredBy) {
        Anchor memory a = anchors[root];
        return (a.anchoredAt != 0, a.anchoredAt, a.leafCount, a.anchoredBy);
    }
}
