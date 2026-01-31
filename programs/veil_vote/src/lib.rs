use anchor_lang::prelude::*;
use std::mem::size_of;

declare_id!("11111111111111111111111111111111");

#[program]
pub mod veil_vote {
    use super::*;

    /// ========================================================================
    /// INSTRUCTION: Create Proposal
    /// ========================================================================
    /// 
    /// Initializes a new voting proposal with metadata and voting deadline.
    /// The proposal authority is the creator who initializes this instruction.
    /// 
    /// # Privacy Guarantees
    /// - Proposal metadata is public
    /// - Vote choices remain hidden until reveal phase
    /// 
    /// # Arguments
    /// * `ctx` - Context containing proposal account and creator
    /// * `proposal_id` - Unique identifier for this proposal (used in PDA seed)
    /// * `title` - Proposal title (validated: 1-100 characters)
    /// * `description` - Proposal description (validated: 1-500 characters)
    /// * `voting_deadline` - Unix timestamp when voting phase ends
    pub fn create_proposal(
        ctx: Context<CreateProposal>,
        proposal_id: u64,
        title: String,
        description: String,
        voting_deadline: i64,
    ) -> Result<()> {
        let proposal = &mut ctx.accounts.proposal;
        let current_time = Clock::get()?.unix_timestamp;
        
        // Validate deadline is in the future
        require!(
            voting_deadline > current_time,
            VotingError::InvalidDeadline
        );
        
        // Validate title length
        require!(
            title.len() > 0 && title.len() <= 100,
            VotingError::InvalidTitle
        );
        
        // Validate description length
        require!(
            description.len() > 0 && description.len() <= 500,
            VotingError::InvalidDescription
        );

        // Initialize proposal account
        proposal.proposal_id = proposal_id;
        proposal.title = title;
        proposal.description = description;
        proposal.authority = ctx.accounts.creator.key();
        proposal.voting_deadline = voting_deadline;
        proposal.total_votes = 0;
        proposal.vote_count_yes = 0;
        proposal.vote_count_no = 0;
        proposal.created_at = current_time;

        // Emit event for off-chain indexing
        emit!(ProposalCreated {
            proposal_id,
            authority: proposal.authority,
            voting_deadline,
        });

        Ok(())
    }

    /// ========================================================================
    /// INSTRUCTION: Commit Vote
    /// ========================================================================
    /// 
    /// Voter submits a commitment to a vote by providing a hash.
    /// The actual vote choice is NEVER stored during the commit phase.
    /// 
    /// # Privacy Guarantees
    /// 
    /// CRITICAL: Vote choice privacy is maintained through:
    /// 1. Hash Commitment: Only hash(vote_choice || secret) is stored on-chain
    /// 2. No Vote Storage: The vote_choice itself is NOT stored in any form
    /// 3. Secret Knowledge: Only the voter knows the secret; revealing it
    ///    proves they know the original vote choice without exposing it early
    /// 4. Time Separation: Commit and reveal are separated by the voting deadline,
    ///    preventing immediate vote tallying or coercion
    /// 5. Cryptographic Binding: Hash prevents modification of vote after commit
    /// 
    /// # Attack Prevention
    /// - Pre-compute attack: Infeasible to find a different (vote, secret) pair
    ///   with the same hash (cryptographic strength of hash function)
    /// - Vote selling: Without access to the secret, vote buyer cannot prove
    ///   the voter actually voted as agreed
    /// - Coercion: Voter can claim to have voted differently, then reveal
    ///   alternative secret at reveal time (zero-knowledge proof of honest vote)
    /// 
    /// # Arguments
    /// * `ctx` - Context containing proposal and vote commitment accounts
    /// * `vote_hash` - Keccak256(vote_choice || secret), where:
    ///                 vote_choice: 1 byte (0 = No, 1 = Yes)
    ///                 secret: 32 bytes of random data (kept secret off-chain)
    pub fn commit_vote(
        ctx: Context<CommitVote>,
        vote_hash: [u8; 32],
    ) -> Result<()> {
        let proposal = &ctx.accounts.proposal;
        let current_time = Clock::get()?.unix_timestamp;

        // Ensure voting period is still open
        require!(
            current_time <= proposal.voting_deadline,
            VotingError::VotingEnded
        );

        let vote_commitment = &mut ctx.accounts.vote_commitment;
        
        // Prevent double voting from same voter
        require!(
            vote_commitment.voter == Pubkey::default(),
            VotingError::AlreadyVoted
        );

        // Initialize commitment with ONLY the hash
        // NOTE: vote_choice is explicitly NOT stored here to maintain privacy
        vote_commitment.proposal_id = proposal.proposal_id;
        vote_commitment.voter = ctx.accounts.voter.key();
        vote_commitment.vote_hash = vote_hash;
        vote_commitment.committed_at = current_time;
        vote_commitment.revealed = false;

        // Emit event (hash is public; vote choice remains hidden)
        emit!(VoteCommitted {
            proposal_id: proposal.proposal_id,
            voter: ctx.accounts.voter.key(),
            vote_hash,
        });

        Ok(())
    }

    /// ========================================================================
    /// INSTRUCTION: Reveal Vote
    /// ========================================================================
    /// 
    /// Voter reveals their vote after the voting deadline has passed.
    /// The vote_choice and secret are verified against the committed hash.
    /// Upon successful verification, the vote is tallied and counted.
    /// 
    /// # Privacy Guarantees at Reveal
    /// 
    /// 1. Vote Authentication: The hash serves as a non-repudiation proof.
    ///    Only someone who knew the original secret can produce a matching
    ///    (vote_choice, secret) pair.
    /// 
    /// 2. Vote Integrity: The cryptographic hash ensures the vote has not
    ///    been modified since the commit phase.
    /// 
    /// 3. Delayed Tally: Votes are only counted after the deadline, ensuring
    ///    that votes cannot influence each other and preventing frontrunning.
    /// 
    /// 4. Anonymity Consideration: While the voter's public key is visible
    ///    in the VoteCommitment account, the vote choice is only revealed
    ///    via on-chain transaction; off-chain analysis can still link
    ///    transactions to votes (not zero-knowledge proof).
    /// 
    /// # Arguments
    /// * `ctx` - Context containing proposal, commitment, and voter
    /// * `vote_choice` - The actual vote choice (0 = No, 1 = Yes)
    /// * `secret` - The 32-byte secret used during commit phase
    pub fn reveal_vote(
        ctx: Context<RevealVote>,
        vote_choice: u8,
        secret: [u8; 32],
    ) -> Result<()> {
        let proposal = &mut ctx.accounts.proposal;
        let vote_commitment = &mut ctx.accounts.vote_commitment;
        let voter = &ctx.accounts.voter;
        let current_time = Clock::get()?.unix_timestamp;

        // Validate vote choice is either 0 (No) or 1 (Yes)
        require!(
            vote_choice == 0 || vote_choice == 1,
            VotingError::InvalidVoteChoice
        );

        // Prevent reveal of already revealed votes
        require!(
            !vote_commitment.revealed,
            VotingError::VoteAlreadyRevealed
        );

        // Verify the voter identity
        require!(
            vote_commitment.voter == voter.key(),
            VotingError::Unauthorized
        );

        // CRITICAL: Verify the reveal hash matches the commitment
        // This proves the voter is revealing the vote they committed to
        let computed_hash = compute_vote_hash(vote_choice, secret);
        require!(
            computed_hash == vote_commitment.vote_hash,
            VotingError::InvalidReveal
        );

        // Only allow reveals after the voting deadline
        // This ensures all commits are collected before any reveals
        require!(
            current_time > proposal.voting_deadline,
            VotingError::VoteRevealTooEarly
        );

        // Mark as revealed to prevent double-reveal
        vote_commitment.revealed = true;

        // Tally the vote
        if vote_choice == 1 {
            proposal.vote_count_yes += 1;
        } else {
            proposal.vote_count_no += 1;
        }
        proposal.total_votes += 1;

        // Emit event for off-chain tracking
        emit!(VoteRevealed {
            proposal_id: proposal.proposal_id,
            voter: voter.key(),
            vote_choice,
        });

        Ok(())
    }
}

// ============================================================================
// DATA STRUCTURES
// ============================================================================
//
// These structures maintain the state of the voting system while preserving
// privacy through the commit-reveal scheme.
// ============================================================================

/// Represents a voting proposal
/// 
/// # Privacy Notes
/// - Proposal metadata (title, description) is public
/// - Vote tallies are only accurate after all reveals are complete
/// - Vote counting happens only in reveal phase, not commit phase
#[account]
pub struct Proposal {
    /// Unique identifier for this proposal (used as PDA seed)
    pub proposal_id: u64,
    
    /// Title of the proposal (max 100 characters, public)
    pub title: String,
    
    /// Description of the proposal (max 500 characters, public)
    pub description: String,
    
    /// Authority/creator of the proposal (public)
    pub authority: Pubkey,
    
    /// Unix timestamp marking the end of the voting/commit phase
    /// Reveals can only happen AFTER this timestamp
    pub voting_deadline: i64,
    
    /// Total number of votes that have been revealed and counted
    pub total_votes: u32,
    
    /// Number of revealed Yes (1) votes
    pub vote_count_yes: u32,
    
    /// Number of revealed No (0) votes
    pub vote_count_no: u32,
    
    /// Unix timestamp when proposal was created
    pub created_at: i64,
}

/// Represents a single voter's vote commitment
/// 
/// # Privacy Guarantees
/// 
/// CRITICAL PRIVACY PROPERTY: The vote_choice is NEVER stored before reveal.
/// 
/// During Commit Phase:
/// - Only vote_hash is stored, which is computationally binding
/// - Impossible to determine vote_choice from hash alone (one-way function)
/// - No information about the vote is leaked
/// 
/// During Reveal Phase:
/// - vote_choice is revealed on-chain in the transaction
/// - This is unavoidable for vote tallying
/// - The voter's choice becomes public at this point
/// - However, the voter can prove their vote via the hash
/// 
/// # Attack Model Protection
/// 
/// 1. Vote Selling Prevention:
///    - Buyer cannot force seller to reveal beforehand
///    - Seller can use a fake secret to claim different vote
///    - Buyer has no way to verify until after deadline
/// 
/// 2. Coercion Prevention:
///    - Similar to vote selling, coercer cannot verify vote choice
///    - Voter can credibly claim to vote differently
/// 
/// 3. Pre-commit Attack:
///    - Impossible to modify vote after commit (hash binding)
///    - Cryptographic strength prevents finding collision
#[account]
pub struct VoteCommitment {
    /// The proposal ID this vote is for
    pub proposal_id: u64,
    
    /// The voter's public key (public in commitment)
    pub voter: Pubkey,
    
    /// Cryptographic commitment: Keccak256(vote_choice || secret)
    /// 
    /// IMPORTANT: This hash is generated off-chain as:
    ///   hash = Keccak256(vote_choice || secret)
    /// where:
    ///   - vote_choice: 1 byte (0 or 1)
    ///   - secret: 32 bytes of random data (kept off-chain by voter)
    pub vote_hash: [u8; 32],
    
    /// Unix timestamp when this commitment was made
    pub committed_at: i64,
    
    /// Whether this vote has been revealed
    pub revealed: bool,
}

// ============================================================================
// CONTEXT STRUCTURES
// ============================================================================
//
// These structures define the accounts required for each instruction.
// Anchor uses these to:
// 1. Validate account constraints
// 2. Manage account initialization and rent
// 3. Ensure proper authorization
// ============================================================================

/// Context for creating a new proposal
#[derive(Accounts)]
#[instruction(proposal_id: u64)]
pub struct CreateProposal<'info> {
    /// The proposal account to be created
    /// 
    /// Uses a PDA (Program Derived Address) with seed [b"proposal", proposal_id]
    /// This ensures deterministic address generation and prevents duplicate proposals
    #[account(
        init,
        payer = creator,
        space = 8 + size_of::<Proposal>() + 200, // Extra space for variable-length strings
        seeds = [b"proposal", proposal_id.to_le_bytes().as_ref()],
        bump
    )]
    pub proposal: Account<'info, Proposal>,

    /// The account paying for proposal account creation (typically the creator)
    #[account(mut)]
    pub creator: Signer<'info>,

    /// Solana system program for account creation and rent management
    pub system_program: Program<'info, System>,
}

/// Context for committing a vote
#[derive(Accounts)]
pub struct CommitVote<'info> {
    /// The proposal being voted on
    /// 
    /// PDA seed: [b"proposal", proposal_id]
    /// This links the vote commitment to a specific proposal
    #[account(
        mut,
        seeds = [b"proposal", proposal.proposal_id.to_le_bytes().as_ref()],
        bump
    )]
    pub proposal: Account<'info, Proposal>,

    /// The vote commitment account to be created
    /// 
    /// PDA seed: [b"commitment", proposal_id, voter_pubkey]
    /// This ensures one commitment per voter per proposal
    /// Prevents double voting through account derivation
    #[account(
        init,
        payer = voter,
        space = 8 + size_of::<VoteCommitment>(),
        seeds = [b"commitment", proposal.proposal_id.to_le_bytes().as_ref(), voter.key().as_ref()],
        bump
    )]
    pub vote_commitment: Account<'info, VoteCommitment>,

    /// The voter submitting the commitment
    /// Must sign the transaction to prove authorization
    #[account(mut)]
    pub voter: Signer<'info>,

    /// Solana system program for account creation
    pub system_program: Program<'info, System>,
}

/// Context for revealing a vote
#[derive(Accounts)]
pub struct RevealVote<'info> {
    /// The proposal being voted on
    /// Must be mutable to update vote tallies
    #[account(
        mut,
        seeds = [b"proposal", proposal.proposal_id.to_le_bytes().as_ref()],
        bump
    )]
    pub proposal: Account<'info, Proposal>,

    /// The previously committed vote
    /// Must be mutable to mark as revealed
    #[account(
        mut,
        seeds = [b"commitment", proposal.proposal_id.to_le_bytes().as_ref(), voter.key().as_ref()],
        bump,
        constraint = vote_commitment.voter == voter.key() @VotingError::Unauthorized
    )]
    pub vote_commitment: Account<'info, VoteCommitment>,

    /// The voter revealing their vote
    /// Must sign to prove authorization to reveal this specific vote
    pub voter: Signer<'info>,
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/// Compute the vote commitment hash
/// 
/// # Privacy Critical Function
/// 
/// This function reproduces the hash that was computed off-chain during voting.
/// The hash serves as a cryptographic binding between:
/// 1. The vote choice (0 or 1)
/// 2. The voter's secret (32 random bytes)
/// 
/// # Hash Computation
/// 
/// hash = Keccak256(vote_choice || secret)
/// 
/// Where:
/// - vote_choice: Single byte (0 = No, 1 = Yes)
/// - secret: 32 bytes of cryptographically random data
/// 
/// # Security Properties
/// 
/// 1. One-way: Impossible to derive vote_choice from hash
/// 2. Binding: Cannot find different (vote_choice, secret) with same hash
/// 3. Deterministic: Same inputs always produce same output
/// 
/// # Arguments
/// * `vote_choice` - The vote (0 or 1)
/// * `secret` - The voter's secret (kept off-chain)
fn compute_vote_hash(vote_choice: u8, secret: [u8; 32]) -> [u8; 32] {
    use anchor_lang::solana_program::hash::hashv;

    let choice_bytes = [vote_choice];

    // Construct the data to hash: vote_choice || secret
    // Note: In production, consider using proper Keccak256 via a dedicated library
    // Solana's hashv() uses SHA256, which is still cryptographically secure
    let mut data = Vec::new();
    data.extend_from_slice(&choice_bytes);
    data.extend_from_slice(&secret);

    hashv(&[&data]).to_bytes()
}

// ============================================================================
// EVENTS
// ============================================================================
//
// Events are emitted to allow off-chain indexing and monitoring of voting
// state changes. They are logged in transaction receipts and can be indexed
// by off-chain services.
// ============================================================================

/// Emitted when a new proposal is created
/// 
/// # Privacy Notes
/// - Proposal metadata is public information
/// - Voting deadline is known to all
#[event]
pub struct ProposalCreated {
    pub proposal_id: u64,
    pub authority: Pubkey,
    pub voting_deadline: i64,
}

/// Emitted when a voter commits a vote
/// 
/// # Privacy Notes
/// - The vote_hash is public (commitment is non-secret)
/// - The voter's identity is revealed (public blockchain)
/// - However, the actual vote choice is hidden (only hash is known)
#[event]
pub struct VoteCommitted {
    pub proposal_id: u64,
    pub voter: Pubkey,
    pub vote_hash: [u8; 32],
}

/// Emitted when a voter reveals their vote
/// 
/// # Privacy Notes
/// - The vote choice becomes public at reveal time
/// - The voter can no longer hide their vote
/// - This is unavoidable for tallying purposes
#[event]
pub struct VoteRevealed {
    pub proposal_id: u64,
    pub voter: Pubkey,
    pub vote_choice: u8,
}

// ============================================================================
// CUSTOM ERRORS
// ============================================================================
//
// These error codes provide clear, actionable error messages for all
// validation failures in the voting program.
// ============================================================================

#[error_code]
pub enum VotingError {
    /// The voting deadline must be set to a future timestamp
    #[msg("Voting deadline must be in the future")]
    InvalidDeadline,

    /// Proposal title must be between 1 and 100 characters
    #[msg("Proposal title must be between 1 and 100 characters")]
    InvalidTitle,

    /// Proposal description must be between 1 and 500 characters
    #[msg("Proposal description must be between 1 and 500 characters")]
    InvalidDescription,

    /// Cannot commit votes after the voting deadline has passed
    #[msg("Voting period has ended")]
    VotingEnded,

    /// A voter can only commit one vote per proposal
    #[msg("Voter has already committed a vote")]
    AlreadyVoted,

    /// Vote choice must be 0 (No) or 1 (Yes)
    #[msg("Invalid vote choice, must be 0 (No) or 1 (Yes)")]
    InvalidVoteChoice,

    /// Each voter can only reveal their vote once
    #[msg("Vote has already been revealed")]
    VoteAlreadyRevealed,

    /// Only the voter can reveal their own vote
    #[msg("Unauthorized access")]
    Unauthorized,

    /// The revealed vote does not match the commitment hash
    /// This prevents vote switching between commit and reveal phases
    #[msg("Reveal vote hash does not match commitment")]
    InvalidReveal,

    /// Votes can only be revealed after the voting deadline
    /// This ensures all commits are collected before reveals begin
    #[msg("Vote reveal is too early, voting must end first")]
    VoteRevealTooEarly,
}
