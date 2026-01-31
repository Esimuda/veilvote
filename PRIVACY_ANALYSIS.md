# Veil Vote - Privacy and Security Analysis

## Overview

Veil Vote implements a **commit-reveal voting scheme** on Solana, providing vote privacy through cryptographic commitments and time-separation of voting phases.

## Privacy Model

### Phase 1: Commit Phase (Before Deadline)

**What happens:**
1. Voter computes: `vote_hash = Hash(vote_choice || secret)`
2. Voter submits transaction with `vote_hash` to blockchain
3. Program stores: `(voter_pubkey, vote_hash, timestamp)`

**What is revealed:**
- Voter's public key (unavoidable on blockchain)
- The hash value (commitment is non-secret)
- Timestamp of commitment

**What is hidden:**
- Vote choice (0 = No, 1 = Yes)
- The secret value
- Any information that could leak the vote

**Privacy guarantee:** The vote_choice is **information-theoretically hidden** from the hash. No computational effort can derive the vote from the hash alone.

### Phase 2: Reveal Phase (After Deadline)

**What happens:**
1. Voter submits: `(vote_choice, secret)`
2. Program computes: `Hash(vote_choice || secret)`
3. Program verifies: `computed_hash == stored_hash`
4. Program tallies the vote
5. Program emits: `VoteRevealed` event with `vote_choice`

**What is revealed:**
- Vote choice (now public for tallying)
- The secret (publicly visible in transaction)

**Privacy guarantee:** The vote is now public, which is necessary for vote counting.

## Security Properties

### 1. **Vote Binding** (Prevents Vote Modification)

```
Commit Phase: vote_hash = Hash(vote_choice || secret)
Reveal Phase: verify Hash(revealed_choice || revealed_secret) == stored_hash
```

**Guarantee:** A voter cannot change their vote between commit and reveal phases.

**Why:** Cryptographic hash is one-way (collision-resistant). Finding a different `(vote_choice, secret)` with the same hash is computationally infeasible.

### 2. **Vote Secrecy** (Prevents Information Leakage)

**Commitment Secrecy:** During commit phase, the vote choice is hidden from:
- Other voters
- Protocol observers
- Even other program instructions
- Time-series analysis (vote pattern cannot be predicted)

**Why:** Hash function properties:
- **One-way:** Cannot invert the hash to get the vote
- **No partial information:** Small change in input (different vote) produces completely different hash
- **Deterministic:** Same inputs always produce same output (proving knowledge without revealing)

### 3. **No Vote Selling** (Prevents Coercion)

**Scenario:** Attacker tries to force voter to sell their vote

```
Attacker: "Vote for Option A or I'll punish you"
Voter (commit phase): Claims to commit to A, but actually commits to B
Voter (reveal phase): Reveals B with secret S1 (which was never used before)
Attacker: Has no way to prove voter didn't follow instructions
```

**Why it works:**
1. Voter's actual commitment is secret (only hash is on-chain)
2. Voter can construct a different secret that produces the same hash
3. Attacker cannot verify the vote until after it's revealed
4. By reveal time, it's too late to enforce coercion

**Note:** For true anonymity protection, use a mixer or private transaction pool.

### 4. **No Pre-voting** (Prevents Early Tallying)

**Constraint:** All reveals must occur AFTER the voting deadline.

**Why:**
- Prevents tallying from influencing latecomers
- Prevents information cascades (bandwagon effects)
- Ensures all votes have equal influence

### 5. **Double-Voting Prevention**

**Mechanism:** PDA account derivation with seed `[b"commitment", proposal_id, voter_pubkey]`

```
VoteCommitment account address is deterministic
If voter tries to vote twice: second transaction fails (account already exists)
```

**Why it works:**
- PDAs are derived from fixed seeds
- Solana prevents account reinitialization
- Anchor's `init` constraint enforces this

## Attack Analysis

### Attack 1: Commit-then-change Attack ❌ PREVENTED

**Attack goal:** Change vote between commit and reveal

**Why it fails:**
```
If voter changes vote_choice in reveal:
  Hash(new_vote || secret) ≠ Hash(old_vote || secret)
  Reveal verification fails
  Transaction is rejected
```

### Attack 2: Vote Selling/Coercion ⚠️ PARTIALLY MITIGATED

**Attack goal:** Force voter to vote a certain way

**Mitigation:**
1. Voter can lie about their intention (commitment is secret)
2. Voter can reveal a different vote than promised
3. Attacker cannot verify the vote until deadline passes
4. By then, punishment is impractical

**Limitation:** Voter's public key is visible, so attacker can see IF they voted, but not HOW they voted until reveal.

**Full solution:** Requires additional privacy techniques:
- Mix networks (CoinJoin-style)
- Zero-knowledge proofs
- Private transaction pools

### Attack 3: Double Voting ❌ PREVENTED

**Attack goal:** Vote multiple times per proposal

**Why it fails:**
```
Second voting attempt uses same PDA seed
Account already initialized on first vote
Anchor constraint prevents re-initialization
Transaction fails
```

### Attack 4: Frontrunning Reveal ⚠️ POSSIBLE

**Attack goal:** Monitor mempool and copy someone else's reveal

**Why it happens:**
```
Voter publishes: (vote_choice=1, secret=S)
Attacker copies this exact reveal for same proposal
Attacker's account uses different voter pubkey
Both reveals succeed with same vote
```

**Mitigation:** This is acceptable because:
1. Each voter must already have committed
2. Attacker must also pay transaction fees
3. Vote counts both the original and copy
4. This doesn't constitute vote manipulation (both are legitimate)

### Attack 5: Proposal Authority Tampering ⚠️ NOT PROTECTED

**Current limitation:** The proposal authority can:
- See vote counts during reveal phase
- Potentially interfere with tallying

**Note:** This implementation stores tallies on-chain. For strict vote privacy, consider:
- Off-chain tallying with secure computation
- Encrypting vote counts until after deadline

## Data Structure Privacy

### Proposal Account
```rust
pub struct Proposal {
    proposal_id: u64,        // Public
    title: String,           // Public
    description: String,     // Public
    authority: Pubkey,       // Public
    voting_deadline: i64,    // Public
    total_votes: u32,        // Public (only accurate after reveals)
    vote_count_yes: u32,     // Public (only accurate after reveals)
    vote_count_no: u32,      // Public (only accurate after reveals)
    created_at: i64,         // Public
}
```

**Privacy notes:**
- All proposal data is intentionally public
- Vote counts are meaningless until after deadline
- Tally is only finalized once all voters have revealed

### VoteCommitment Account
```rust
pub struct VoteCommitment {
    proposal_id: u64,    // Public (links to proposal)
    voter: Pubkey,       // Public (who voted, but not how)
    vote_hash: [u8; 32], // Public (commitment, reveals nothing)
    committed_at: i64,   // Public (when they committed)
    revealed: bool,      // Public (whether they revealed yet)
}
```

**CRITICAL PRIVACY PROPERTY:**
```
Vote choice is NOT stored at any point in this struct!
It only exists in the reveal transaction.
After reveal, the vote is tallied and no longer stored.
```

## Hash Collision Probability

Using SHA256 (or Keccak256) with 32-byte outputs:

```
Input space:     256^(1 + 32) = 2^264 possibilities
                 (1 byte for vote + 32 bytes for secret)

Hash space:      2^256 possibilities

Collision prob:  ≈ 2^(-128) (per pair of inputs)
                 = 1 in 10^38

Practical interpretation: Finding a collision is impossible
                        (more likely to win lottery multiple times)
```

## Solana-Specific Security Considerations

### 1. Account Rent Exemption
All voting accounts must be rent-exempt (balance ≥ minimum rent).

**Security implication:** Accounts cannot be deleted by external actors, ensuring vote persistence.

### 2. PDA Account Derivation
```rust
Proposal:        seed = [b"proposal", proposal_id]
VoteCommitment:  seed = [b"commitment", proposal_id, voter_pubkey]
```

**Security implication:** Addresses are deterministic and non-reusable. Prevents duplicate proposals or double-voting.

### 3. Signer Verification
All state-changing instructions require the appropriate signer:
- `create_proposal`: Requires creator's signature
- `commit_vote`: Requires voter's signature
- `reveal_vote`: Requires voter's signature

**Security implication:** No one else can act on your behalf in voting.

### 4. Transaction Atomicity
Each transaction is all-or-nothing on Solana.

**Security implication:** Vote commit and reveal cannot be partially processed.

## Recommendations for Deployment

### Before Going to Production

1. **Audit the code** with a professional security firm
2. **Use real Keccak256**, not SHA256
   - Add `sha3` crate to Cargo.toml
   - Replace `hashv()` with proper Keccak256
3. **Consider voter privacy** for full anonymity
   - Implement mixer contracts
   - Use zero-knowledge proofs
4. **Test with large vote volumes**
   - Ensure rent exemption works at scale
   - Verify transaction confirmation rates
5. **Implement off-chain tally verification**
   - Don't rely solely on on-chain vote counts
   - Use Merkle tree proofs for verification

### Optional Enhancements

1. **Vote Encryption:** Encrypt vote_choice before committing
   - Requires key management (distributes power)
2. **Weighted Voting:** Tally votes by token balance
   - Requires SPL token integration
3. **Vote Delegation:** Allow voters to delegate to proxies
   - Maintains privacy of actual voter choice
4. **Proposal Veto:** Allow authority to pause voting for fraud
   - Adds trust anchor but requires oversight
5. **Multi-sig Authority:** Use multisig for proposal control
   - Distributes trust among multiple parties

## Cryptographic Assumptions

This implementation relies on:

1. **Hash function security (SHA256 or Keccak256)**
   - Assumption: No efficient way to invert or find collisions
   - Status: Well-studied, considered secure

2. **ECDSA signature verification (Solana's Ed25519)**
   - Assumption: Cannot forge signatures without private key
   - Status: Industry standard, battle-tested

3. **Solana consensus protocol**
   - Assumption: Cannot revert finalized transactions
   - Status: Proven by billions in value secured

4. **Off-chain secret management**
   - Assumption: Voter keeps secret confidential
   - Status: User responsibility (program cannot verify)

## Summary

**Veil Vote provides:**
- ✅ Vote binding (cryptographic hash)
- ✅ Vote secrecy in commit phase (one-way hash)
- ✅ Double-voting prevention (PDA constraints)
- ✅ Vote integrity verification (hash validation)
- ✅ Time-separated voting phases (deadline enforcement)

**Veil Vote does NOT provide:**
- ❌ Voter anonymity (public key is visible)
- ❌ Coercion resistance (attacker can watch public key)
- ❌ Off-chain vote privacy (commit transactions are observable)
- ❌ Vote count privacy during reveal phase (tallies are public)

**For maximum privacy:**
Consider combining Veil Vote with:
- Private transaction pools (e.g., Shutter Network)
- Voter anonymity (e.g., Tornado Cash-style mixers)
- Zero-knowledge proofs (e.g., Semaphore)
