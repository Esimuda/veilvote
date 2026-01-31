# Veil Vote - Instruction Reference

## Quick Reference

### Instruction 1: create_proposal

**Purpose:** Initialize a new voting proposal

**Signature:**
```rust
fn create_proposal(
    proposal_id: u64,
    title: String,
    description: String,
    voting_deadline: i64,
) -> Result<()>
```

**Input Validation:**
- `proposal_id`: Any non-zero value
- `title`: Length 1-100 (UTF-8 characters)
- `description`: Length 1-500 (UTF-8 characters)
- `voting_deadline`: Must be > current time (Unix timestamp)

**Accounts Required:**
```rust
#[derive(Accounts)]
pub struct CreateProposal<'info> {
    #[account(init, payer = creator, ...)]
    pub proposal: Account<'info, Proposal>,
    #[account(mut)]
    pub creator: Signer<'info>,
    pub system_program: Program<'info, System>,
}
```

**Account Derivation:**
```
Proposal PDA = Program Derived Address
  Program ID: veil_vote program
  Seeds: [b"proposal", proposal_id.to_le_bytes()]
  Expected address: Deterministic per proposal_id
```

**State Changes:**
```
BEFORE:
├─ proposal: Non-existent

AFTER:
├─ proposal (initialized):
│  ├─ proposal_id: {input}
│  ├─ title: {input}
│  ├─ description: {input}
│  ├─ authority: creator.pubkey
│  ├─ voting_deadline: {input}
│  ├─ total_votes: 0
│  ├─ vote_count_yes: 0
│  ├─ vote_count_no: 0
│  └─ created_at: current_time
```

**Events Emitted:**
```rust
ProposalCreated {
    proposal_id: u64,
    authority: Pubkey,
    voting_deadline: i64,
}
```

**Error Conditions:**
| Code | Condition | Message |
|------|-----------|---------|
| 6000 | voting_deadline ≤ current_time | "Voting deadline must be in the future" |
| 6001 | title.len() = 0 or > 100 | "Proposal title must be between 1 and 100 characters" |
| 6002 | desc.len() = 0 or > 500 | "Proposal description must be between 1 and 500 characters" |

**Example:**
```typescript
const proposalId = new BN(12345);
const title = "Fund Development";
const description = "Allocate 100 SOL for team development";
const votingDeadline = Math.floor(Date.now() / 1000) + 86400; // 24h from now

await program.methods
    .createProposal(proposalId, title, description, votingDeadline)
    .accounts({
        proposal: proposalPda,
        creator: wallet.publicKey,
        systemProgram: anchor.web3.SystemProgram.programId,
    })
    .rpc();
```

---

### Instruction 2: commit_vote

**Purpose:** Submit a private vote commitment without revealing choice

**Signature:**
```rust
fn commit_vote(vote_hash: [u8; 32]) -> Result<()>
```

**Input Validation:**
- `vote_hash`: 32-byte hash computed off-chain as `Hash(vote_choice || secret)`

**Off-Chain Hash Computation (Voter must do this):**
```
vote_choice: 1 byte (0 = No, 1 = Yes)
secret: 32 bytes of random data (KEEP THIS SECRET!)
vote_hash = Hash(vote_choice || secret)
                 └─ Keccak256 or SHA256
```

**Critical Privacy Property:**
- The vote_choice is NEVER transmitted to the program
- Only the hash is stored on-chain
- Hash is one-way: vote_choice cannot be derived from hash

**Accounts Required:**
```rust
#[derive(Accounts)]
pub struct CommitVote<'info> {
    #[account(mut, seeds = [b"proposal", ...])]
    pub proposal: Account<'info, Proposal>,
    #[account(init, payer = voter, 
              seeds = [b"commitment", proposal_id, voter])]
    pub vote_commitment: Account<'info, VoteCommitment>,
    #[account(mut)]
    pub voter: Signer<'info>,
    pub system_program: Program<'info, System>,
}
```

**Account Derivation:**
```
VoteCommitment PDA = Program Derived Address
  Program ID: veil_vote program
  Seeds: [b"commitment", proposal_id.to_le_bytes(), voter.pubkey]
  Property: Unique per voter per proposal (prevents double-voting)
```

**State Changes:**
```
BEFORE:
├─ proposal: Existing
├─ vote_commitment: Non-existent

AFTER:
├─ proposal: Unchanged
├─ vote_commitment (initialized):
│  ├─ proposal_id: {from proposal}
│  ├─ voter: voter.pubkey
│  ├─ vote_hash: {input}
│  ├─ committed_at: current_time
│  └─ revealed: false
```

**Events Emitted:**
```rust
VoteCommitted {
    proposal_id: u64,
    voter: Pubkey,
    vote_hash: [u8; 32],
}
```

**Error Conditions:**
| Code | Condition | Message |
|------|-----------|---------|
| 6003 | current_time > proposal.voting_deadline | "Voting period has ended" |
| 6004 | vote_commitment already exists | "Voter has already committed a vote" |

**Example:**
```typescript
// Step 1: Voter generates secret and vote choice
const secret = crypto.getRandomValues(new Uint8Array(32));
const voteChoice = 1; // 0 = No, 1 = Yes

// Step 2: Compute hash off-chain
const data = Buffer.concat([
    Buffer.from([voteChoice]),
    Buffer.from(secret),
]);
const voteHash = createHash("sha256").update(data).digest();

// Step 3: Submit commitment (without revealing vote)
await program.methods
    .commitVote(Array.from(voteHash))
    .accounts({
        proposal: proposalPda,
        voteCommitment: commitmentPda,
        voter: wallet.publicKey,
        systemProgram: anchor.web3.SystemProgram.programId,
    })
    .rpc();

// Step 4: CRITICAL - Store secret securely (NOT sent to program)
// Store in: encrypted database, HSM, secure storage, etc.
// NEVER share with anyone
localStorage.setItem(`secret_${proposalId}`, voteHash.toString("hex"));
```

---

### Instruction 3: reveal_vote

**Purpose:** Reveal vote after deadline and update tally

**Signature:**
```rust
fn reveal_vote(
    vote_choice: u8,
    secret: [u8; 32],
) -> Result<()>
```

**Input Parameters:**
- `vote_choice`: 0 (No) or 1 (Yes) - must match original commitment
- `secret`: 32-byte secret used during commit phase

**Validation Logic:**
```
1. Verify vote_choice ∈ {0, 1}
2. Verify vote not already revealed
3. Verify voter is the original signer
4. Compute: computed_hash = Hash(vote_choice || secret)
5. Verify: computed_hash == stored_vote_hash
6. Verify: current_time > proposal.voting_deadline
7. Update proposal vote counts
8. Mark vote as revealed
```

**Accounts Required:**
```rust
#[derive(Accounts)]
pub struct RevealVote<'info> {
    #[account(mut, seeds = [b"proposal", ...])]
    pub proposal: Account<'info, Proposal>,
    #[account(mut, seeds = [b"commitment", ...], 
              constraint = vote_commitment.voter == voter.key())]
    pub vote_commitment: Account<'info, VoteCommitment>,
    pub voter: Signer<'info>,
}
```

**State Changes:**
```
BEFORE:
├─ proposal:
│  ├─ vote_count_yes: Y
│  ├─ vote_count_no: N
│  └─ total_votes: T
├─ vote_commitment:
│  └─ revealed: false

AFTER (if vote_choice == 1):
├─ proposal:
│  ├─ vote_count_yes: Y + 1
│  ├─ vote_count_no: N
│  └─ total_votes: T + 1
├─ vote_commitment:
│  └─ revealed: true

AFTER (if vote_choice == 0):
├─ proposal:
│  ├─ vote_count_yes: Y
│  ├─ vote_count_no: N + 1
│  └─ total_votes: T + 1
├─ vote_commitment:
│  └─ revealed: true
```

**Events Emitted:**
```rust
VoteRevealed {
    proposal_id: u64,
    voter: Pubkey,
    vote_choice: u8,
}
```

**Error Conditions:**
| Code | Condition | Message |
|------|-----------|---------|
| 6005 | vote_choice ∉ {0, 1} | "Invalid vote choice, must be 0 (No) or 1 (Yes)" |
| 6006 | vote_commitment.revealed == true | "Vote has already been revealed" |
| 6007 | voter.key() ≠ vote_commitment.voter | "Unauthorized access" |
| 6008 | Hash(vote_choice \|\| secret) ≠ stored_hash | "Reveal vote hash does not match commitment" |
| 6009 | current_time ≤ proposal.voting_deadline | "Vote reveal is too early, voting must end first" |

**Example:**
```typescript
// Step 1: Wait until voting deadline passes
const proposal = await program.account.proposal.fetch(proposalPda);
const now = Math.floor(Date.now() / 1000);
if (now <= proposal.votingDeadline) {
    throw new Error("Voting period still active");
}

// Step 2: Retrieve stored secret from secure storage
const secretHex = localStorage.getItem(`secret_${proposalId}`);
const secret = new Uint8Array(Buffer.from(secretHex, "hex"));

// Step 3: Determine vote choice (must match original)
const voteChoice = 1; // Example: Yes

// Step 4: Verify hash matches (optional, for user UX)
const data = Buffer.concat([
    Buffer.from([voteChoice]),
    Buffer.from(secret),
]);
const expectedHash = createHash("sha256").update(data).digest();
const commitment = await program.account.voteCommitment.fetch(commitmentPda);
if (!expectedHash.equals(commitment.voteHash)) {
    throw new Error("Vote hash mismatch - did you change your vote?");
}

// Step 5: Reveal vote on-chain
await program.methods
    .revealVote(voteChoice, Array.from(secret))
    .accounts({
        proposal: proposalPda,
        voteCommitment: commitmentPda,
        voter: wallet.publicKey,
    })
    .rpc();

// Step 6: Clean up stored secret
localStorage.removeItem(`secret_${proposalId}`);

// Step 7: Check updated tally
const updatedProposal = await program.account.proposal.fetch(proposalPda);
console.log(`Updated Yes votes: ${updatedProposal.voteCountYes}`);
console.log(`Updated No votes: ${updatedProposal.voteCountNo}`);
```

---

## Complete Workflow Timeline

```
TIME LINE FOR A SINGLE PROPOSAL

T0: Proposal Created
└─ Authority submits create_proposal
   ├─ Creates Proposal account
   ├─ Sets voting_deadline = T0 + D
   └─ Emits ProposalCreated event

T0 → T0+D: Voting Phase (Commit)
└─ Each voter calls commit_vote
   ├─ Off-chain: Computes vote_hash = Hash(choice || secret)
   ├─ On-chain: Creates VoteCommitment with hash
   ├─ Stores secret securely off-chain (NOT sent to program)
   └─ Emits VoteCommitted event
   
   STATE: vote_choice is HIDDEN
   - Only hash visible on-chain
   - Secret kept off-chain
   - Voter is revealed, vote is not

T0+D: Deadline Reached
└─ Voting period ends
   ├─ No more commit_vote calls accepted
   └─ Reveal phase begins

T0+D → T0+D+R: Reveal Phase (Reveals)
└─ Each voter calls reveal_vote
   ├─ Off-chain: Retrieves stored secret
   ├─ On-chain: Program verifies Hash(choice || secret)
   ├─ On-chain: Updates vote counts
   ├─ On-chain: Marks vote as revealed
   └─ Emits VoteRevealed event
   
   STATE: vote_choice is NOW VISIBLE
   - Vote revealed on-chain
   - Tallies updated
   - Vote becomes public record

T0+D+R: All Reveals Complete (Optional)
└─ Final tally available
   ├─ vote_count_yes + vote_count_no = total_votes
   ├─ Result determined: Yes vs No comparison
   └─ Ready for execution of proposal
```

---

## Privacy Guarantees by Phase

### Commit Phase (Before Deadline)

**What's Hidden:**
```
Original Data:
├─ vote_choice: 0 or 1 (HIDDEN)
└─ secret: 32 bytes (HIDDEN)

On-Chain:
├─ vote_hash: Hash(vote_choice || secret)
│  └─ Appears random, no information leakage
├─ voter: Pubkey (PUBLIC)
│  └─ Who voted is known, not how they voted
└─ committed_at: Timestamp (PUBLIC)
```

**Privacy Mechanism:**
- Hash function is one-way
- Impossible to invert: vote_choice ≠ Hash^(-1)(vote_hash)
- No partial information: changing vote changes hash completely
- Secret is unknown: cannot be guessed (2^256 possibilities)

---

### Reveal Phase (After Deadline)

**What's Revealed:**
```
Original Data:
├─ vote_choice: 0 or 1 (NOW PUBLIC)
└─ secret: 32 bytes (NOW PUBLIC)

On-Chain:
├─ vote_hash: Stored (PUBLIC - unchanged)
├─ vote_choice: Revealed in transaction (PUBLIC)
├─ voter: Pubkey (PUBLIC)
└─ revealed: true
```

**Why It Must Be Public:**
- Vote needs to be counted
- Tallying requires knowing the choice
- Public record for audit and verification

**Privacy Trade-off:**
- Vote is no longer hidden
- Voter's choice is linked to their public key
- Not anonymous unless using privacy-preserving identity layer

---

## Hash Computation Details

### On-Chain Hash Function

```rust
fn compute_vote_hash(vote_choice: u8, secret: [u8; 32]) -> [u8; 32] {
    use anchor_lang::solana_program::hash::hashv;
    
    let choice_bytes = [vote_choice];
    let mut data = Vec::new();
    data.extend_from_slice(&choice_bytes);      // 1 byte
    data.extend_from_slice(&secret);             // 32 bytes
                                                 // TOTAL: 33 bytes
    
    hashv(&[&data]).to_bytes()  // SHA256(33 bytes) → 32 bytes
}
```

### Off-Chain Hash Computation (Voter)

**JavaScript/TypeScript:**
```typescript
function computeVoteHash(voteChoice: number, secret: Uint8Array): Uint8Array {
    const choiceBytes = Buffer.from([voteChoice]);
    const data = Buffer.concat([choiceBytes, Buffer.from(secret)]);
    return createHash("sha256").update(data).digest();
}
```

**Python:**
```python
import hashlib

def compute_vote_hash(vote_choice: int, secret: bytes) -> bytes:
    data = bytes([vote_choice]) + secret
    return hashlib.sha256(data).digest()
```

**Important:**
- Off-chain and on-chain implementations MUST produce identical hash
- Use same hash algorithm (SHA256 or Keccak256)
- Byte order must match (little-endian or big-endian)
- No additional transformations

---

## Example: Complete Voting Scenario

**Scenario:** 3 voters on a proposal with 10-second voting window

```
T0: create_proposal
├─ proposal_id: 1
├─ title: "Fund Team"
├─ voting_deadline: T0 + 10 seconds
└─ Proposal account created

T1 (T0 + 1s): Alice commits vote
├─ Generates: secret_a = random(32)
├─ Computes: hash_a = Hash(1 || secret_a)  // Yes vote
├─ Stores: secret_a locally (securely)
├─ Sends: commit_vote(hash_a)
├─ Result: VoteCommitment{voter: alice, hash: hash_a, revealed: false}
└─ Event: VoteCommitted{voter: alice, vote_hash: hash_a}

T2 (T0 + 2s): Bob commits vote
├─ Generates: secret_b = random(32)
├─ Computes: hash_b = Hash(0 || secret_b)  // No vote
├─ Stores: secret_b locally
├─ Sends: commit_vote(hash_b)
└─ Event: VoteCommitted{voter: bob, vote_hash: hash_b}

T3 (T0 + 3s): Charlie commits vote
├─ Generates: secret_c = random(32)
├─ Computes: hash_c = Hash(1 || secret_c)  // Yes vote
├─ Stores: secret_c locally
├─ Sends: commit_vote(hash_c)
└─ Event: VoteCommitted{voter: charlie, vote_hash: hash_c}

State at T3:
└─ Proposal:
   ├─ total_votes: 0  (tallying hasn't started)
   ├─ vote_count_yes: 0
   └─ vote_count_no: 0
   
PRIVACY STATUS: All votes are HIDDEN
- Only three hashes visible: hash_a, hash_b, hash_c
- Three voters visible: alice, bob, charlie
- But vote choices unknown

T10 (T0 + 10s): Voting deadline reached
└─ No more commits allowed
   └─ Any commit_vote call would fail: VotingEnded

T11 (T0 + 11s): Alice reveals vote
├─ Retrieves: secret_a from storage
├─ Sends: reveal_vote(1, secret_a)  // Reveal Yes + secret
├─ Verification: Hash(1 || secret_a) == hash_a ✓
├─ Effect: vote_count_yes = 1, total_votes = 1
└─ Event: VoteRevealed{voter: alice, vote_choice: 1}

T12 (T0 + 12s): Bob reveals vote
├─ Retrieves: secret_b from storage
├─ Sends: reveal_vote(0, secret_b)  // Reveal No + secret
├─ Verification: Hash(0 || secret_b) == hash_b ✓
├─ Effect: vote_count_no = 1, total_votes = 2
└─ Event: VoteRevealed{voter: bob, vote_choice: 0}

T13 (T0 + 13s): Charlie reveals vote
├─ Retrieves: secret_c from storage
├─ Sends: reveal_vote(1, secret_c)  // Reveal Yes + secret
├─ Verification: Hash(1 || secret_c) == hash_c ✓
├─ Effect: vote_count_yes = 2, total_votes = 3
└─ Event: VoteRevealed{voter: charlie, vote_choice: 1}

Final State:
└─ Proposal:
   ├─ total_votes: 3
   ├─ vote_count_yes: 2 ✓ (Alice, Charlie)
   ├─ vote_count_no: 1  (Bob)
   └─ Result: PASSED (2 > 1)

PRIVACY STATUS: Voting complete
- All votes are now PUBLIC
- Each voter's choice linked to their pubkey
- Transparent, verifiable tally
```

---

## Key Points Summary

✅ **Before Deadline:**
- Commits accepted
- Reveals rejected (too early)
- Votes are secret

✅ **After Deadline:**
- Commits rejected (too late)
- Reveals accepted
- Votes are revealed
- Tallying happens

✅ **Critical:**
- Vote choice NEVER stored before reveal
- Hash is binding (cannot change vote)
- Secret must be kept secure by voter
- Only voter can reveal their vote

✅ **Verification:**
- Hash must match: `Hash(choice || secret) == stored_hash`
- Prevents vote tampering
- Cryptographically guaranteed

---

**Reference Version:** 1.0.0  
**Last Updated:** January 31, 2026
