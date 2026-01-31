'use client';

import React from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { CreateProposalComponent } from '@/components/CreateProposal';
import { CommitVoteComponent } from '@/components/CommitVote';
import { RevealVoteComponent } from '@/components/RevealVote';

/**
 * Main voting interface component
 */
export function VotingInterface() {
  const { publicKey, connected } = useWallet();

  if (!connected || !publicKey) {
    return (
      <div style={{ padding: '20px', textAlign: 'center' }}>
        <h2>Veil Vote - Private Solana Voting</h2>
        <p style={{ color: '#666' }}>Connect your wallet to get started</p>
        <p style={{ fontSize: '12px', color: '#999' }}>Connected to: Devnet</p>
      </div>
    );
  }

  return (
    <div style={{ padding: '20px', maxWidth: '800px', margin: '0 auto' }}>
      <h1>Veil Vote - Private Voting System</h1>
      <p style={{ color: '#666', marginBottom: '20px' }}>
        Wallet: {publicKey.toString().slice(0, 10)}...
      </p>

      <CreateProposalComponent />
      <CommitVoteComponent />
      <RevealVoteComponent />

      <div style={{ marginTop: '40px', padding: '20px', background: '#f0f0f0', borderRadius: '4px' }}>
        <h3>How it works:</h3>
        <ol>
          <li><strong>Create Proposal:</strong> Set up a new voting proposal with title and deadline</li>
          <li><strong>Commit Vote:</strong> Choose your vote and submit hash (vote choice stays hidden)</li>
          <li><strong>Reveal Vote:</strong> After deadline, reveal your vote and secret to be counted</li>
        </ol>
        <p style={{ fontSize: '12px', color: '#666', marginTop: '10px' }}>
          ⚠️ <strong>Note:</strong> This is a demo. In production, secrets should be stored encrypted.
        </p>
      </div>
    </div>
  );
}
