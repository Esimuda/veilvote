# 📚 Veil Vote Documentation Index

Welcome to **Veil Vote**, a production-grade Solana voting program with private vote commitments and secure reveals.

## Quick Start

1. **New to the project?** Start with [README.md](README.md)
2. **Want to understand privacy?** Read [PRIVACY_ANALYSIS.md](PRIVACY_ANALYSIS.md)
3. **Ready to integrate?** Follow [INTEGRATION_GUIDE.md](INTEGRATION_GUIDE.md)
4. **Need instruction details?** See [INSTRUCTION_REFERENCE.md](INSTRUCTION_REFERENCE.md)

---

## 📖 Complete Documentation Map

### Getting Started 🚀

| Document | Purpose | Audience | Read Time |
|----------|---------|----------|-----------|
| [README.md](README.md) | Quick start, building, testing | Everyone | 5 min |
| [VERIFICATION_CHECKLIST.md](VERIFICATION_CHECKLIST.md) | Implementation verification | Project Reviewers | 10 min |

### Understanding the System 🔍

| Document | Purpose | Audience | Read Time |
|----------|---------|----------|-----------|
| [IMPLEMENTATION_SUMMARY.md](IMPLEMENTATION_SUMMARY.md) | Architecture, specs, deployment | Engineers | 15 min |
| [INSTRUCTION_REFERENCE.md](INSTRUCTION_REFERENCE.md) | Detailed instruction documentation | Integrators | 20 min |
| [PRIVACY_ANALYSIS.md](PRIVACY_ANALYSIS.md) | Complete privacy model & security | Security Teams | 30 min |

### Integration & Development 💻

| Document | Purpose | Audience | Read Time |
|----------|---------|----------|-----------|
| [INTEGRATION_GUIDE.md](INTEGRATION_GUIDE.md) | Client integration examples | Developers | 25 min |
| [programs/veil_vote/src/lib.rs](programs/veil_vote/src/lib.rs) | Complete source code | Rust Engineers | 30 min |

---

## 📋 Documentation by Purpose

### "I want to understand the project"
1. [README.md](README.md) - Overview and features
2. [IMPLEMENTATION_SUMMARY.md](IMPLEMENTATION_SUMMARY.md) - Architecture and specs
3. [PRIVACY_ANALYSIS.md](PRIVACY_ANALYSIS.md) - Security deep-dive

### "I need to build/deploy this"
1. [README.md](README.md) - Building instructions
2. [VERIFICATION_CHECKLIST.md](VERIFICATION_CHECKLIST.md) - Pre-deployment checklist
3. [IMPLEMENTATION_SUMMARY.md](IMPLEMENTATION_SUMMARY.md) - Deployment guide

### "I want to integrate with my app"
1. [INSTRUCTION_REFERENCE.md](INSTRUCTION_REFERENCE.md) - Instruction signatures
2. [INTEGRATION_GUIDE.md](INTEGRATION_GUIDE.md) - TypeScript examples
3. [PRIVACY_ANALYSIS.md](PRIVACY_ANALYSIS.md) - Security considerations

### "I need to audit this code"
1. [VERIFICATION_CHECKLIST.md](VERIFICATION_CHECKLIST.md) - Feature verification
2. [PRIVACY_ANALYSIS.md](PRIVACY_ANALYSIS.md) - Attack analysis
3. [programs/veil_vote/src/lib.rs](programs/veil_vote/src/lib.rs) - Source code review

### "I want to understand the privacy model"
1. [INSTRUCTION_REFERENCE.md](INSTRUCTION_REFERENCE.md) - How voting works
2. [PRIVACY_ANALYSIS.md](PRIVACY_ANALYSIS.md) - Complete privacy guarantees
3. [INTEGRATION_GUIDE.md](INTEGRATION_GUIDE.md) - Practical secret management

---

## 🔑 Key Concepts Explained

### 1. The Voting Process

```
┌─────────────────────────────────────────────────────────┐
│ PHASE 1: COMMIT (Before Deadline)                      │
├─────────────────────────────────────────────────────────┤
│ 1. Voter generates secret (off-chain)                  │
│ 2. Voter computes hash = Hash(vote || secret)         │
│ 3. Voter submits hash to blockchain (vote hidden)     │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│ PHASE 2: REVEAL (After Deadline)                       │
├─────────────────────────────────────────────────────────┤
│ 1. Voter submits (vote, secret) to blockchain         │
│ 2. Program verifies hash matches                       │
│ 3. Program counts vote in tally                        │
│ 4. Vote is now public                                  │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│ RESULT: Vote Counted & Verified                        │
└─────────────────────────────────────────────────────────┘
```

**Why This Is Private:**
- During Phase 1: Vote is hidden (only hash visible)
- During Phase 2: Vote must be revealed to count it
- Time separation prevents coercion

See: [INSTRUCTION_REFERENCE.md](INSTRUCTION_REFERENCE.md#workflow-timeline)

### 2. Account Structure

```
Proposal Account (PDA):
├─ proposal_id: Unique ID
├─ title, description: Public
├─ voting_deadline: End of voting
├─ vote_count_yes, vote_count_no: Tallies
└─ created_at: Timestamp

VoteCommitment Account (PDA per voter):
├─ proposal_id: Which proposal
├─ voter: Who voted (public key)
├─ vote_hash: Hash(vote || secret)  ← HIDES VOTE
├─ committed_at: When committed
└─ revealed: Has vote been revealed?
```

**Key Property:** Vote choice is NEVER stored in VoteCommitment account.

See: [IMPLEMENTATION_SUMMARY.md](IMPLEMENTATION_SUMMARY.md#data-structures)

### 3. Privacy Guarantees

| Guarantee | How It Works | Evidence |
|-----------|-------------|----------|
| **Vote Binding** | Hash prevents vote modification | Hash verification |
| **Vote Secrecy** | Hash hides vote until reveal | One-way function |
| **No Double Voting** | PDA makes address unique per voter | Account derivation |
| **No Early Tallying** | Deadline enforcement | Time-based checks |
| **No Vote Tampering** | Hash collision resistance | Cryptography |

See: [PRIVACY_ANALYSIS.md](PRIVACY_ANALYSIS.md)

---

## 🛠️ Technical Details

### Three Instructions

**1. create_proposal** - Initialize voting
```rust
fn create_proposal(
    proposal_id: u64,
    title: String,
    description: String,
    voting_deadline: i64,
) -> Result<()>
```

**2. commit_vote** - Submit vote privately
```rust
fn commit_vote(vote_hash: [u8; 32]) -> Result<()>
```

**3. reveal_vote** - Reveal and tally vote
```rust
fn reveal_vote(
    vote_choice: u8,    // 0 or 1
    secret: [u8; 32],   // Original secret
) -> Result<()>
```

See: [INSTRUCTION_REFERENCE.md](INSTRUCTION_REFERENCE.md)

### Account Validation

- ✅ PDA-based account derivation
- ✅ Signer verification
- ✅ Constraint checking
- ✅ Rent exemption
- ✅ Account initialization guards

See: [IMPLEMENTATION_SUMMARY.md](IMPLEMENTATION_SUMMARY.md#account-validation)

### Error Handling

10 custom error codes for all validation failures:

| Error | Code | Meaning |
|-------|------|---------|
| InvalidDeadline | 6000 | Deadline in past |
| InvalidTitle | 6001 | Title length invalid |
| InvalidDescription | 6002 | Description length invalid |
| VotingEnded | 6003 | Cannot commit after deadline |
| AlreadyVoted | 6004 | Voter already committed |
| InvalidVoteChoice | 6005 | Vote must be 0 or 1 |
| VoteAlreadyRevealed | 6006 | Already revealed |
| Unauthorized | 6007 | Not the voter |
| InvalidReveal | 6008 | Hash mismatch |
| VoteRevealTooEarly | 6009 | Deadline not passed |

See: [INSTRUCTION_REFERENCE.md](INSTRUCTION_REFERENCE.md#error-codes)

---

## 🔐 Security Analysis

### Protected Against

✅ **Vote Modification** - Hash binding prevents changing vote  
✅ **Double Voting** - PDA account derivation prevents duplicates  
✅ **Vote Tampering** - Hash verification on reveal  
✅ **Unauthorized Access** - Signer validation  
✅ **Vote Selling (Verification)** - Secret is hidden  

### Partially Protected

⚠️ **Coercion** - Voter can use fake secret (unverifiable)  
⚠️ **Information Cascades** - Deadline separation helps  

### Not Protected

❌ **Voter Anonymity** - Public key visible  
❌ **Vote Count Hiding** - Tallies are public  
❌ **Vote Selling (Enforcement)** - Coercer can watch pubkey  

**Solution:** Combine with privacy-preserving technologies (mixers, ring signatures, zero-knowledge proofs).

See: [PRIVACY_ANALYSIS.md](PRIVACY_ANALYSIS.md#attack-analysis)

---

## 💻 Development Workflow

### Building
```bash
cd Veilvote
anchor build
```

### Testing
```bash
anchor test
```

### Integration (TypeScript)
```typescript
import * as anchor from "@coral-xyz/anchor";
import { VeilVote } from "./idl/veil_vote";

const program = anchor.workspace.VeilVote as Program<VeilVote>;
// See INTEGRATION_GUIDE.md for complete examples
```

### Deployment
```bash
# Devnet
anchor deploy --provider.cluster devnet

# Mainnet (after audit)
anchor deploy
```

See: [INTEGRATION_GUIDE.md](INTEGRATION_GUIDE.md)

---

## 📊 Project Statistics

| Metric | Value |
|--------|-------|
| **Program Code** | 584 lines |
| **Documentation** | 3000+ lines |
| **Instructions** | 3 |
| **Account Types** | 2 |
| **Error Codes** | 10 |
| **Events** | 3 |
| **Test Coverage** | Template provided |

---

## ✅ Verification Status

| Component | Status |
|-----------|--------|
| Core Instructions | ✅ Complete |
| Account Structures | ✅ Complete |
| Validation Logic | ✅ Complete |
| Privacy Model | ✅ Complete |
| Documentation | ✅ Complete |
| Security Analysis | ✅ Complete |
| Code Comments | ✅ 65% |
| Testing | ⚠️ Template provided |
| Security Audit | ❌ Pending |

See: [VERIFICATION_CHECKLIST.md](VERIFICATION_CHECKLIST.md)

---

## 🚀 Deployment Checklist

### Before Devnet
- [x] Code written
- [x] Documentation complete
- [ ] Unit tests pass
- [ ] Local testing complete

### Before Mainnet
- [ ] Security audit passed
- [ ] Devnet testing complete
- [ ] Program ID updated
- [ ] Monitoring set up
- [ ] Off-chain tally verification ready

See: [IMPLEMENTATION_SUMMARY.md](IMPLEMENTATION_SUMMARY.md#deployment-checklist)

---

## 📚 Additional Resources

### For Solana Developers
- [Solana Documentation](https://docs.solana.com)
- [Anchor Book](https://book.anchor-lang.com)
- [SPL Token Standard](https://spl.solana.com)

### For Cryptography
- [Cryptographic Hash Functions](https://en.wikipedia.org/wiki/Cryptographic_hash_function)
- [Commitment Schemes](https://en.wikipedia.org/wiki/Commitment_scheme)
- [Zero-Knowledge Proofs](https://en.wikipedia.org/wiki/Zero-knowledge_proof)

### For Privacy
- [Privacy-Enhancing Technologies](https://en.wikipedia.org/wiki/Privacy-enhancing_technologies)
- [Monero Ring Signatures](https://www.monero.cc)
- [Tornado Cash Mixer](https://tornado.cash)

---

## 🤝 How to Use This Documentation

1. **First Time?** → Start with [README.md](README.md)
2. **Technical Questions?** → Check [INSTRUCTION_REFERENCE.md](INSTRUCTION_REFERENCE.md)
3. **Security Questions?** → Read [PRIVACY_ANALYSIS.md](PRIVACY_ANALYSIS.md)
4. **Integration Help?** → Follow [INTEGRATION_GUIDE.md](INTEGRATION_GUIDE.md)
5. **Code Review?** → See [VERIFICATION_CHECKLIST.md](VERIFICATION_CHECKLIST.md)

---

## 📝 Document Version History

| Document | Version | Last Updated | Status |
|----------|---------|--------------|--------|
| README.md | 1.0 | Jan 31, 2026 | ✅ Complete |
| PRIVACY_ANALYSIS.md | 1.0 | Jan 31, 2026 | ✅ Complete |
| INTEGRATION_GUIDE.md | 1.0 | Jan 31, 2026 | ✅ Complete |
| INSTRUCTION_REFERENCE.md | 1.0 | Jan 31, 2026 | ✅ Complete |
| IMPLEMENTATION_SUMMARY.md | 1.0 | Jan 31, 2026 | ✅ Complete |
| VERIFICATION_CHECKLIST.md | 1.0 | Jan 31, 2026 | ✅ Complete |
| lib.rs | 1.0 | Jan 31, 2026 | ✅ Complete |

---

## 🎯 Next Steps

### For Builders
1. Review [README.md](README.md)
2. Build: `anchor build`
3. Test: `anchor test`
4. Follow [INTEGRATION_GUIDE.md](INTEGRATION_GUIDE.md)

### For Security Auditors
1. Read [PRIVACY_ANALYSIS.md](PRIVACY_ANALYSIS.md)
2. Review [programs/veil_vote/src/lib.rs](programs/veil_vote/src/lib.rs)
3. Check [VERIFICATION_CHECKLIST.md](VERIFICATION_CHECKLIST.md)
4. Test error conditions

### For Deployers
1. Review [IMPLEMENTATION_SUMMARY.md](IMPLEMENTATION_SUMMARY.md)
2. Complete security audit
3. Test on devnet
4. Update program ID
5. Deploy to mainnet

---

## ❓ FAQ

**Q: Is my vote private?**  
A: Yes, during the commit phase. Your vote choice is hidden via cryptographic hashing. After the deadline, votes are revealed for tallying.

**Q: Can someone steal my vote?**  
A: No. Only you can reveal your vote because you have the secret. Revealing requires your signature.

**Q: What if I forget my secret?**  
A: You cannot reveal your vote without the secret. Store it securely!

**Q: Is this anonymous?**  
A: No. Your public key is visible. For anonymity, combine with privacy-preserving identity systems.

**Q: Can you change your vote?**  
A: No. The hash binding prevents vote modification between phases.

See: [PRIVACY_ANALYSIS.md](PRIVACY_ANALYSIS.md#faq) for more

---

## 📞 Support

For questions:
1. Check relevant documentation
2. Review code comments in lib.rs
3. Run `anchor build` to verify setup
4. Run `anchor test` for validation

---

**Welcome to Veil Vote!** 🎉

Built with ❤️ for secure, private voting on Solana.

---

*Documentation Version 1.0 - January 31, 2026*
