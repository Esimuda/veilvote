import * as anchor from '@coral-xyz/anchor';
import { PublicKey, Connection, clusterApiUrl } from '@solana/web3.js';

// Update these with your actual program ID and IDL
export const PROGRAM_ID = new PublicKey('11111111111111111111111111111111');

// Minimal IDL for type safety
export const IDL = {
  version: '0.1.0',
  name: 'veil_vote',
  instructions: [
    {
      name: 'createProposal',
      accounts: [],
      args: [],
    },
    {
      name: 'commitVote',
      accounts: [],
      args: [],
    },
    {
      name: 'revealVote',
      accounts: [],
      args: [],
    },
  ],
};

/**
 * Get Solana connection
 */
export function getConnection(cluster: 'devnet' | 'mainnet' = 'devnet'): Connection {
  const endpoint = cluster === 'devnet' 
    ? clusterApiUrl('devnet')
    : clusterApiUrl('mainnet-beta');
  return new Connection(endpoint, 'confirmed');
}

/**
 * Get proposal PDA
 */
export function getProposalPDA(proposalId: number): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('proposal'),
      new anchor.BN(proposalId).toBuffer('le', 8),
    ],
    PROGRAM_ID
  );
}

/**
 * Get vote commitment PDA
 */
export function getVoteCommitmentPDA(
  proposalId: number,
  voter: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('commitment'),
      new anchor.BN(proposalId).toBuffer('le', 8),
      voter.toBuffer(),
    ],
    PROGRAM_ID
  );
}
