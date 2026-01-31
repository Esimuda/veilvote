# Veil Vote - Integration Guide

## Building the Program

```bash
cd Veilvote
anchor build
```

This will compile the Rust program and generate IDL (Interface Description Language) files for client integration.

## Program Instructions

### 1. Create Proposal

**On-chain:**
```rust
pub fn create_proposal(
    proposal_id: u64,
    title: String,
    description: String,
    voting_deadline: i64,
) -> Result<()>
```

**Off-chain client example (TypeScript):**
```typescript
import * as anchor from "@coral-xyz/anchor";
import { VeilVote } from "./idl/veil_vote";

const program = anchor.workspace.VeilVote as Program<VeilVote>;

// Create proposal
const proposalId = new anchor.BN(1);
const title = "Fund Treasury";
const description = "Allocate 100 SOL to treasury for development";
const votingDeadline = Math.floor(Date.now() / 1000) + 86400; // 24 hours from now

const [proposalPda] = await anchor.web3.PublicKey.findProgramAddress(
    [Buffer.from("proposal"), proposalId.toBuffer("le", 8)],
    program.programId
);

await program.methods
    .createProposal(proposalId, title, description, votingDeadline)
    .accounts({
        proposal: proposalPda,
        creator: wallet.publicKey,
        systemProgram: anchor.web3.SystemProgram.programId,
    })
    .signers([wallet])
    .rpc();
```

### 2. Commit Vote

**On-chain:**
```rust
pub fn commit_vote(vote_hash: [u8; 32]) -> Result<()>
```

**Client workflow:**

```typescript
// Step 1: Voter generates secret (off-chain)
const secret = crypto.getRandomValues(new Uint8Array(32));
const voteChoice = 1; // 0 = No, 1 = Yes

// Step 2: Voter computes hash (off-chain)
// Using Web3.js Keccak256 or equivalent
import { createHash } from "crypto";

function computeVoteHash(voteChoice: number, secret: Uint8Array): Uint8Array {
    const data = Buffer.concat([
        Buffer.from([voteChoice]),
        Buffer.from(secret),
    ]);
    return Buffer.from(createHash("sha256").update(data).digest());
}

const voteHash = computeVoteHash(voteChoice, secret);

// Step 3: Voter submits commitment (on-chain)
const [commitmentPda] = await anchor.web3.PublicKey.findProgramAddress(
    [
        Buffer.from("commitment"),
        proposalId.toBuffer("le", 8),
        wallet.publicKey.toBuffer(),
    ],
    program.programId
);

await program.methods
    .commitVote(Array.from(voteHash))
    .accounts({
        proposal: proposalPda,
        voteCommitment: commitmentPda,
        voter: wallet.publicKey,
        systemProgram: anchor.web3.SystemProgram.programId,
    })
    .signers([wallet])
    .rpc();

// Step 4: Voter KEEPS THEIR SECRET SAFE (critical!)
// Never share the secret with anyone
localStorage.setItem(`secret_${proposalId}`, Buffer.from(secret).toString("hex"));
```

### 3. Reveal Vote

**On-chain:**
```rust
pub fn reveal_vote(vote_choice: u8, secret: [u8; 32]) -> Result<()>
```

**Client workflow:**

```typescript
// Step 1: Wait until voting deadline has passed
const proposal = await program.account.proposal.fetch(proposalPda);
const currentTime = Math.floor(Date.now() / 1000);

if (currentTime <= proposal.votingDeadline) {
    throw new Error("Voting period still active, cannot reveal yet");
}

// Step 2: Retrieve stored secret (from secure storage)
const secretHex = localStorage.getItem(`secret_${proposalId}`);
const secret = new Uint8Array(Buffer.from(secretHex, "hex"));
const voteChoice = 1; // The vote choice to reveal

// Step 3: Verify hash matches (optional, for UX)
const expectedHash = computeVoteHash(voteChoice, secret);
const storedCommitment = await program.account.voteCommitment.fetch(commitmentPda);
if (!Buffer.from(expectedHash).equals(Buffer.from(storedCommitment.voteHash))) {
    throw new Error("Vote hash mismatch! Did you change your vote?");
}

// Step 4: Reveal vote (on-chain)
await program.methods
    .revealVote(voteChoice, Array.from(secret))
    .accounts({
        proposal: proposalPda,
        voteCommitment: commitmentPda,
        voter: wallet.publicKey,
    })
    .signers([wallet])
    .rpc();

// Step 5: Clear secret from storage (optional)
localStorage.removeItem(`secret_${proposalId}`);
```

## Complete Voting Workflow Example

```typescript
// ============================================================================
// Complete voting example
// ============================================================================

import * as anchor from "@coral-xyz/anchor";
import { BN, Program } from "@coral-xyz/anchor";
import { VeilVote } from "./idl/veil_vote";
import { createHash } from "crypto";

const program = anchor.workspace.VeilVote as Program<VeilVote>;
const wallet = anchor.AnchorProvider.env().wallet;

async function runCompleteVotingExample() {
    // ========================================================================
    // Phase 1: Create Proposal
    // ========================================================================
    
    console.log("📋 Creating proposal...");
    
    const proposalId = new BN(Date.now());
    const title = "Fund Development Team";
    const description = "Allocate 50 SOL monthly budget for the development team";
    const votingDeadline = Math.floor(Date.now() / 1000) + 10; // 10 seconds (for demo)
    
    const [proposalPda] = await anchor.web3.PublicKey.findProgramAddress(
        [Buffer.from("proposal"), proposalId.toBuffer("le", 8)],
        program.programId
    );
    
    await program.methods
        .createProposal(proposalId, title, description, votingDeadline)
        .accounts({
            proposal: proposalPda,
            creator: wallet.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
        })
        .rpc();
    
    console.log(`✅ Proposal created: ${proposalPda.toString()}`);
    
    // ========================================================================
    // Phase 2: Voting/Commit Phase (before deadline)
    // ========================================================================
    
    console.log("\n🗳️  Committing vote...");
    
    // Voter generates secret (NEVER SHARE THIS!)
    const secret = crypto.getRandomValues(new Uint8Array(32));
    const voteChoice = 1; // 1 = Yes
    
    // Compute hash
    const data = Buffer.concat([
        Buffer.from([voteChoice]),
        Buffer.from(secret),
    ]);
    const voteHash = Buffer.from(
        createHash("sha256").update(data).digest()
    );
    
    // Store secret securely (in real app: encrypted storage, HSM, etc.)
    const storedSecrets = new Map<string, Uint8Array>();
    storedSecrets.set(proposalId.toString(), secret);
    
    const [commitmentPda] = await anchor.web3.PublicKey.findProgramAddress(
        [
            Buffer.from("commitment"),
            proposalId.toBuffer("le", 8),
            wallet.publicKey.toBuffer(),
        ],
        program.programId
    );
    
    await program.methods
        .commitVote(Array.from(voteHash))
        .accounts({
            proposal: proposalPda,
            voteCommitment: commitmentPda,
            voter: wallet.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
        })
        .rpc();
    
    console.log(`✅ Vote committed with hash: ${voteHash.toString("hex").slice(0, 16)}...`);
    console.log("⚠️  SECRET GENERATED AND STORED (KEEP IT SAFE!)");
    
    // ========================================================================
    // Phase 3: Wait for voting deadline
    // ========================================================================
    
    console.log("\n⏳ Waiting for voting deadline...");
    
    const proposal = await program.account.proposal.fetch(proposalPda);
    const now = Math.floor(Date.now() / 1000);
    const waitTime = proposal.votingDeadline - now + 1;
    
    if (waitTime > 0) {
        console.log(`Waiting ${waitTime} seconds...`);
        await new Promise(resolve => setTimeout(resolve, waitTime * 1000));
    }
    
    // ========================================================================
    // Phase 4: Reveal Vote (after deadline)
    // ========================================================================
    
    console.log("\n🔓 Revealing vote...");
    
    const storedSecret = storedSecrets.get(proposalId.toString());
    if (!storedSecret) {
        throw new Error("Secret not found!");
    }
    
    await program.methods
        .revealVote(voteChoice, Array.from(storedSecret))
        .accounts({
            proposal: proposalPda,
            voteCommitment: commitmentPda,
            voter: wallet.publicKey,
        })
        .rpc();
    
    console.log(`✅ Vote revealed: ${voteChoice === 1 ? "YES" : "NO"}`);
    
    // ========================================================================
    // Phase 5: Check Results
    // ========================================================================
    
    console.log("\n📊 Final Results:");
    
    const finalProposal = await program.account.proposal.fetch(proposalPda);
    console.log(`Title: ${finalProposal.title}`);
    console.log(`Total votes: ${finalProposal.totalVotes}`);
    console.log(`Yes votes: ${finalProposal.voteCountYes}`);
    console.log(`No votes: ${finalProposal.voteCountNo}`);
    console.log(`Resolution: ${
        finalProposal.voteCountYes > finalProposal.voteCountNo ? "PASSED ✅" : "REJECTED ❌"
    }`);
}

// Run the example
runCompleteVotingExample().catch(console.error);
```

## Error Handling

The program returns the following errors:

```typescript
enum VotingError {
    InvalidDeadline = 6000,           // Deadline in the past
    InvalidTitle = 6001,              // Title length invalid
    InvalidDescription = 6002,        // Description length invalid
    VotingEnded = 6003,               // Voting period over
    AlreadyVoted = 6004,              // Voter already committed
    InvalidVoteChoice = 6005,         // Vote not 0 or 1
    VoteAlreadyRevealed = 6006,       // Vote already revealed
    Unauthorized = 6007,              // Not the voter
    InvalidReveal = 6008,             // Hash mismatch
    VoteRevealTooEarly = 6009,        // Deadline not passed yet
}
```

**Proper error handling in client:**

```typescript
try {
    await program.methods
        .commitVote(voteHash)
        .accounts({ ... })
        .rpc();
} catch (error) {
    if (error.error?.errorCode?.code === "VotingEnded") {
        console.error("❌ Voting period has ended");
    } else if (error.error?.errorCode?.code === "AlreadyVoted") {
        console.error("❌ You have already voted");
    } else {
        console.error("❌ Error:", error.message);
    }
}
```

## Querying Vote State

```typescript
// Check if a proposal exists
const proposal = await program.account.proposal.fetch(proposalPda);

// Check if a voter has committed
const commitment = await program.account.voteCommitment.fetch(commitmentPda);
console.log(`Committed: ${!commitment.revealed}`);
console.log(`Revealed: ${commitment.revealed}`);

// Find all proposals
const allProposals = await program.account.proposal.all();
console.log(`Total proposals: ${allProposals.length}`);

// Find all votes for a specific proposal
const allVotes = await program.account.voteCommitment.all([
    { memcmp: { offset: 8, bytes: proposalId.toString() } }
]);
console.log(`Total votes on proposal: ${allVotes.length}`);

// Count revealed vs unrevealed
const revealed = allVotes.filter(v => v.account.revealed).length;
const pending = allVotes.length - revealed;
console.log(`Revealed: ${revealed}, Pending: ${pending}`);
```

## Testing

Run the included test suite:

```bash
anchor test
```

This will:
1. Start a local Solana validator
2. Deploy the program
3. Run all test cases
4. Report results

## Security Checklist for Deployers

Before deploying to mainnet:

- [ ] Code audited by security firm
- [ ] All error cases tested
- [ ] Vote tallying verified independently
- [ ] Rent exemption calculations confirmed
- [ ] Program upgraded to production program ID
- [ ] Testing completed on devnet
- [ ] Monitoring/alerting set up for events
- [ ] Off-chain tally verification implemented
- [ ] Voter education materials prepared

## Advanced Topics

### Vote Delegation

For proxy voting, store delegation relationships separately:

```rust
#[account]
pub struct Delegation {
    pub delegator: Pubkey,  // Original voter
    pub delegate: Pubkey,   // Who they delegated to
    pub proposal_id: u64,   // Specific proposal
}
```

### Weighted Voting

Integrate SPL tokens:

```rust
#[account(
    constraint = token_account.mint == voting_token_mint,
    constraint = token_account.owner == voter.key(),
)]
pub token_account: Account<'info, TokenAccount>,
```

Then use `token_account.amount` as vote weight when tallying.

### Vote Encryption

For additional privacy, encrypt the vote in the commitment phase and decrypt only after deadline passes (requires threshold cryptography).

### Off-chain Tallying

Use Merkle trees or zero-knowledge proofs for verifiable off-chain vote counting.
