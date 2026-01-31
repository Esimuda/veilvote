# Veil Vote Frontend - Development Notes

## Solana Network Configuration

By default, this app connects to **Devnet** for development and testing.

### Update RPC Endpoint

To use a different network or custom RPC endpoint, edit [src/utils/solana.ts](src/utils/solana.ts):

```typescript
export function getConnection(cluster: 'devnet' | 'mainnet' = 'devnet'): Connection {
  const endpoint = cluster === 'devnet' 
    ? 'https://api.devnet.solana.com' // Change this
    : clusterApiUrl('mainnet-beta');
  return new Connection(endpoint, 'confirmed');
}
```

## Program ID Configuration

Update the program ID in [src/utils/solana.ts](src/utils/solana.ts):

```typescript
export const PROGRAM_ID = new PublicKey('YOUR_PROGRAM_ID_HERE');
```

After deploying your Veil Vote program:
```bash
anchor deploy
```

Copy the program ID from the output and update it above.

## Using the Frontend

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Development Server
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

### 3. Connect Wallet
- Click "Select Wallet" button in top-right
- Choose Phantom, Slope, or Solflare
- Approve connection request

### 4. Create a Proposal
- Fill in Proposal ID, Title, Description
- Set voting deadline (days)
- Click "Create Proposal"

### 5. Commit Your Vote
- Enter Proposal ID
- Select vote choice (Yes/No)
- Click "Commit Vote"
- **Save your secret!** It's displayed after submission

### 6. Reveal Your Vote
- Wait until voting deadline passes
- Copy your stored secret
- Enter Proposal ID and secret
- Select vote choice
- Click "Verify Hash" to check (optional)
- Click "Reveal Vote" to submit

## Privacy & Security

### ⚠️ Secret Storage

In this demo, secrets are stored in browser memory. **Do not use in production!**

Secure alternatives:
- Encrypted localStorage with password
- Browser extensions (like MetaMask)
- Secure enclave / HSM
- Web Crypto API with proper key management

### Vote Hash Computation

The vote hash is computed locally off-chain using SHA256:
```typescript
hash = Hash(vote_choice || secret)
```

Where:
- `vote_choice`: 1 byte (0 = No, 1 = Yes)
- `secret`: 32 bytes of random data

Only the hash is sent to the blockchain, never the vote choice.

## Connecting to Your Program

### Manual Transaction Building

The current implementation shows console logs of what transactions would be sent. To actually send transactions:

1. **Get program IDL**: Copy from `../programs/veil_vote/target/idl/veil_vote.json` after building
2. **Create client**: Use Anchor client to build instructions
3. **Sign & send**: Use `sendTransaction` from wallet adapter

Example implementation in [INTEGRATION_GUIDE.md](../INTEGRATION_GUIDE.md)

### Using Anchor Client

```typescript
import * as anchor from '@coral-xyz/anchor';
import type { VeilVote } from '../idl/veil_vote';

const program = new anchor.Program(
  IDL as unknown as VeilVote,
  PROGRAM_ID,
  new anchor.AnchorProvider(connection, wallet as any, {})
);

// Create proposal
await program.methods
  .createProposal(proposalId, title, description, votingDeadline)
  .accounts({
    proposal: proposalPda,
    creator: publicKey,
    systemProgram: anchor.web3.SystemProgram.programId,
  })
  .signers([wallet])
  .rpc();
```

## Troubleshooting

### "Wallet not connected"
- Click "Select Wallet" button
- Approve connection request in wallet app

### "Program ID not found"
- Update PROGRAM_ID in `src/utils/solana.ts`
- Use program ID from `anchor deploy` output

### Hash mismatch on reveal
- Make sure vote choice matches original commitment
- Check secret is copied correctly
- Secret must be hex-encoded (64 characters)

### Transactions failing on devnet
- Check wallet has sufficient SOL balance
- Verify Devnet is selected in wallet
- Try airdrop: [SOL Faucet](https://solfaucet.com)

## Building for Production

### 1. Set Production Network
```typescript
// src/utils/solana.ts
const network = process.env.NEXT_PUBLIC_SOLANA_NETWORK === 'mainnet'
  ? WalletAdapterNetwork.Mainnet
  : WalletAdapterNetwork.Devnet;
```

### 2. Build for Production
```bash
npm run build
npm start
```

### 3. Deploy to Vercel
```bash
vercel
```

### 4. Security Checklist
- [ ] Use encrypted secret storage
- [ ] Validate all inputs on frontend and backend
- [ ] Test with real Solana program
- [ ] Audit Solana program security
- [ ] Set up monitoring and alerting
- [ ] Use HTTPS only

## Environment Variables

Create `.env.local`:
```
NEXT_PUBLIC_SOLANA_NETWORK=devnet
NEXT_PUBLIC_RPC_ENDPOINT=https://api.devnet.solana.com
NEXT_PUBLIC_PROGRAM_ID=YourProgramIdHere
```

## File Structure

```
app/
├── src/
│   ├── app/
│   │   ├── page.tsx          # Home page
│   │   ├── layout.tsx        # Root layout
│   │   └── globals.css       # Global styles
│   ├── components/
│   │   ├── WalletSetup.tsx   # Wallet connection
│   │   ├── VotingInterface.tsx # Main UI
│   │   ├── CreateProposal.tsx # Create proposal form
│   │   ├── CommitVote.tsx    # Vote commit form
│   │   └── RevealVote.tsx    # Vote reveal form
│   └── utils/
│       ├── crypto.ts         # Hash computation
│       └── solana.ts         # Solana interactions
├── package.json              # Dependencies
├── tsconfig.json             # TypeScript config
├── next.config.js            # Next.js config
└── README.md                 # This file
```

## Resources

- [Next.js Documentation](https://nextjs.org/docs)
- [Solana Web3.js](https://solana-labs.github.io/solana-web3.js/)
- [Wallet Adapter](https://github.com/solana-labs/wallet-adapter)
- [Anchor Framework](https://www.anchor-lang.com/)

## Support

For issues with:
- **Solana transactions**: See [INTEGRATION_GUIDE.md](../INTEGRATION_GUIDE.md)
- **Privacy/security**: See [PRIVACY_ANALYSIS.md](../PRIVACY_ANALYSIS.md)
- **Program logic**: See [README.md](../README.md)
