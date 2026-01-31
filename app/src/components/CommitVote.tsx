'use client';

import React, { useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { computeVoteHash, generateSecret, uint8ArrayToHex } from '@/utils/crypto';
import { getProposalPDA, getVoteCommitmentPDA } from '@/utils/solana';

/**
 * Commit Vote Component
 * Voter submits a commitment to a vote (hashed locally)
 */
export function CommitVoteComponent() {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');
  const [success, setSuccess] = useState<string>('');

  const [formData, setFormData] = useState({
    proposalId: '',
    voteChoice: '1', // 1 = Yes, 0 = No
  });

  const [storedSecret, setStoredSecret] = useState<string>('');

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleCommitVote = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!publicKey) {
      setError('Wallet not connected');
      return;
    }

    if (!formData.proposalId) {
      setError('Proposal ID required');
      return;
    }

    setLoading(true);

    try {
      // Generate secret locally
      const secret = generateSecret();
      const secretHex = uint8ArrayToHex(secret);

      // Compute vote hash
      const voteChoice = parseInt(formData.voteChoice);
      const voteHash = computeVoteHash(voteChoice, secret);
      const voteHashHex = uint8ArrayToHex(voteHash);

      // Store secret locally (in memory for demo)
      setStoredSecret(secretHex);

      // Get PDAs
      const [proposalPda] = getProposalPDA(parseInt(formData.proposalId));
      const [commitmentPda] = getVoteCommitmentPDA(parseInt(formData.proposalId), publicKey);

      setSuccess(
        `Vote commitment created!\n` +
        `Vote Hash: ${voteHashHex.slice(0, 16)}...\n` +
        `Secret stored (keep safe!)`
      );

      console.log('Commit vote transaction would be sent here');
      console.log({
        proposalId: formData.proposalId,
        voteChoice,
        voteHash: Array.from(voteHash),
        proposalPda: proposalPda.toString(),
        commitmentPda: commitmentPda.toString(),
        secretHex, // In real app, store encrypted
      });
    } catch (err: any) {
      setError(err.message || 'Failed to commit vote');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ border: '1px solid #ccc', padding: '20px', marginBottom: '20px' }}>
      <h2>Commit Vote (Private)</h2>
      <form onSubmit={handleCommitVote}>
        <div style={{ marginBottom: '10px' }}>
          <label>Proposal ID:</label>
          <input
            type="number"
            name="proposalId"
            value={formData.proposalId}
            onChange={handleInputChange}
            placeholder="e.g., 1"
            style={{ width: '100%', padding: '8px', marginTop: '5px' }}
          />
        </div>

        <div style={{ marginBottom: '10px' }}>
          <label>Vote Choice:</label>
          <select
            name="voteChoice"
            value={formData.voteChoice}
            onChange={handleInputChange}
            style={{ width: '100%', padding: '8px', marginTop: '5px' }}
          >
            <option value="1">Yes</option>
            <option value="0">No</option>
          </select>
        </div>

        <button type="submit" disabled={loading || !publicKey} style={{ padding: '10px 20px' }}>
          {loading ? 'Committing...' : 'Commit Vote'}
        </button>
      </form>

      {storedSecret && (
        <div style={{ background: '#ffffcc', padding: '10px', marginTop: '10px', borderRadius: '4px' }}>
          <p>
            <strong>⚠️ Secret (stored in browser):</strong>
            <br />
            {storedSecret.slice(0, 16)}...
            <br />
            <small>In production, store this encrypted in secure storage!</small>
          </p>
        </div>
      )}

      {error && <p style={{ color: 'red', marginTop: '10px' }}>{error}</p>}
      {success && (
        <pre style={{ color: 'green', marginTop: '10px', whiteSpace: 'pre-wrap' }}>
          {success}
        </pre>
      )}
    </div>
  );
}
