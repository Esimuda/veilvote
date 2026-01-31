# Veil Vote Frontend - Quick Start Guide

## 📁 Project Structure

```
app/
├── .env.example              # Environment template
├── .gitignore                # Git ignore
├── next.config.js            # Next.js config
├── package.json              # Dependencies
├── tsconfig.json             # TypeScript config
├── README.md                 # Detailed docs
│
├── public/                   # Static assets
│
└── src/
    ├── app/
    │   ├── layout.tsx        # Root layout
    │   ├── page.tsx          # Home page (/)
    │   └── globals.css       # Global styles
    │
    ├── components/
    │   ├── index.ts          # Component exports
    │   ├── WalletSetup.tsx   # Wallet connection context
    │   ├── VotingInterface.tsx # Main voting UI
    │   ├── CreateProposal.tsx # Create proposal form
    │   ├── CommitVote.tsx    # Commit vote form
    │   └── RevealVote.tsx    # Reveal vote form
    │
    └── utils/
        ├── crypto.ts         # Hash computation (local)
        └── solana.ts         # Program & PDA helpers
```

## 🚀 Installation & Setup

### 1. Install Dependencies
```bash
cd c:\Users\pc\Desktop\Veilvote\app
npm install
```

### 2. Configure Environment
Copy `.env.example` to `.env.local` and update:
```bash
cp .env.example .env.local
```

Edit `.env.local`:
```env
# Use devnet for development
NEXT_PUBLIC_SOLANA_NETWORK=devnet

# Your deployed program ID
NEXT_PUBLIC_PROGRAM_ID=YourProgramIdHere
```

### 3. Run Development Server
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## ⚙️ Configuration

### Update Program ID

After deploying your Solana program:

```bash
cd c:\Users\pc\Desktop\Veilvote
anchor build
anchor deploy
```

Copy the program ID from output and update in `.env.local`:
```
NEXT_PUBLIC_PROGRAM_ID=<your-program-id>
```

Also update in `src/utils/solana.ts`:
```typescript
export const PROGRAM_ID = new PublicKey('YourProgramIdHere');
```

### Change Network (Devnet → Mainnet)

Edit `src/components/WalletSetup.tsx`:
```typescript
const network = WalletAdapterNetwork.Mainnet; // Change from Devnet
```

## 🎯 Features Overview

### 1. Wallet Connection
- Phantom, Slope, Solflare wallets supported
- One-click connection via button in top-right
- Automatic network detection (Devnet/Mainnet)

### 2. Create Proposal
```
Input:
  - Proposal ID (unique identifier)
  - Title (max 100 chars)
  - Description (max 500 chars)
  - Days until deadline

Output:
  - Proposal PDA address
  - Success/error message
```

### 3. Commit Vote (Private)
```
Input:
  - Proposal ID
  - Vote Choice (Yes/No)

Process (Off-Chain):
  1. Generate random 32-byte secret
  2. Compute: hash = SHA256(vote_choice || secret)
  3. Store secret locally (browser)
  4. Send only hash to blockchain

Output:
  - Vote hash (first 16 chars shown)
  - Stored secret (for later reveal)
```

### 4. Reveal Vote (After Deadline)
```
Input:
  - Proposal ID
  - Vote Choice (must match original)
  - Secret (hex format)

Process (Off-Chain):
  1. Verify hash: SHA256(vote_choice || secret)
  2. Send to blockchain
  3. Program tallies the vote

Output:
  - Confirmation of reveal
  - Updated vote tallies
```

## 🔐 Security Notes

### Secret Management

**Current Implementation (Demo):**
- Secrets stored in browser memory
- Lost on page refresh
- Visible in browser console

**For Production:**
1. **Encrypted localStorage**
   ```typescript
   // Encrypt with password
   const encrypted = encrypt(secret, password);
   localStorage.setItem('secret', encrypted);
   ```

2. **Browser Extension**
   - Use MetaMask-style storage
   - Hardware wallet integration

3. **Secure Enclave**
   - Server-side encrypted storage
   - Web Crypto API

4. **Hardware Security Module (HSM)**
   - For enterprise deployments
   - Maximum security

### Hash Computation

The hash is computed **locally** using SHA256:
```
Input:   [vote_choice (1 byte) | secret (32 bytes)]
Hash:    SHA256(input) → 32 bytes
Storage: Only hash sent to blockchain
         Secret kept off-chain
```

This ensures:
- ✅ Vote choice hidden before deadline
- ✅ Vote cannot be modified (hash binding)
- ✅ Secret required to prove vote

## 📱 Usage Walkthrough

### Step 1: Connect Wallet
1. Click "Select Wallet" (top-right)
2. Choose your wallet (Phantom recommended)
3. Approve connection in wallet app
4. Wallet address appears in top-right

### Step 2: Create a Proposal
1. Fill in form:
   - Proposal ID: `1`
   - Title: `Fund Development`
   - Description: `Allocate 100 SOL for development`
   - Days: `1`
2. Click "Create Proposal"
3. See "Proposal created" message with PDA address

### Step 3: Commit Your Vote
1. Fill in form:
   - Proposal ID: `1`
   - Vote Choice: `Yes`
2. Click "Commit Vote"
3. See success message with vote hash
4. **Save the secret!** (shown in yellow box)
   - Example: `a1b2c3d4...` (64 hex chars)

### Step 4: Wait for Deadline
- Wait 1 day (or adjust deadline in Step 2)

### Step 5: Reveal Your Vote
1. Fill in form:
   - Proposal ID: `1`
   - Vote Choice: `Yes` (must match)
   - Secret: `a1b2c3d4...` (paste from Step 3)
2. Click "Verify Hash" (optional)
   - Shows if secret matches
3. Click "Reveal Vote"
4. See confirmation with vote tallies

## 🧪 Testing Without Real Transactions

The current implementation logs transaction details to console without sending them. To test:

1. **Check browser console** (F12 → Console)
2. **See transaction details** printed
3. **Verify PDAs** are correct

To actually send transactions, implement the transaction signing:

```typescript
// Example in component
const tx = await program.methods
  .createProposal(id, title, desc, deadline)
  .accounts({ /* ... */ })
  .signers([wallet])
  .rpc();

console.log('Transaction:', tx);
```

## 🛠️ Development Commands

```bash
# Install dependencies
npm install

# Run dev server (http://localhost:3000)
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Lint code
npm run lint
```

## 📦 Dependencies

Core:
- `next`: React framework
- `react`: UI library
- `typescript`: Type safety

Solana:
- `@solana/web3.js`: Solana RPC client
- `@solana/wallet-adapter-react`: Wallet context
- `@solana/wallet-adapter-react-ui`: Wallet UI
- `@solana/wallet-adapter-wallets`: Wallet implementations
- `@coral-xyz/anchor`: Solana program utilities

## 🐛 Common Issues

### Issue: "Wallet not connected"
**Solution:**
- Click "Select Wallet" button
- Approve in wallet app
- Refresh page if needed

### Issue: "Program not found"
**Solution:**
- Deploy program: `anchor deploy`
- Update PROGRAM_ID in `.env.local`
- Update in `src/utils/solana.ts`

### Issue: "Hash mismatch"
**Solution:**
- Verify vote choice matches original
- Check secret is copied correctly
- Secret must be 64 hex characters

### Issue: Transactions not working
**Solution:**
- Ensure wallet has SOL balance
- Check correct network (Devnet)
- Airdrop SOL: [faucet.solana.com](https://faucet.solana.com)

## 📚 Further Reading

- [README.md](./README.md) - Detailed documentation
- [INTEGRATION_GUIDE.md](../INTEGRATION_GUIDE.md) - Full integration examples
- [PRIVACY_ANALYSIS.md](../PRIVACY_ANALYSIS.md) - Security analysis
- [Solana Docs](https://docs.solana.com/)
- [Anchor Docs](https://www.anchor-lang.com/)

## ✅ Checklist for Going Live

- [ ] Deploy Solana program to devnet/mainnet
- [ ] Update PROGRAM_ID in config
- [ ] Test all features on devnet
- [ ] Set up encrypted secret storage
- [ ] Configure production environment
- [ ] Set up monitoring/alerts
- [ ] Security audit completed
- [ ] Deploy to production hosting (Vercel, etc.)

## 🎉 You're Ready!

Your Veil Vote frontend is ready to use. Connect your wallet and start voting! 🗳️

For questions, refer to the detailed [README.md](./README.md) in this folder.
