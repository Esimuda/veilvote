'use client';

import React, { useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { computeVoteHash, hexToUint8Array, uint8ArrayToHex } from '@/utils/crypto';
import { getProposalPDA, getVoteCommitmentPDA } from '@/utils/solana';

/**
 * Reveal Vote Component
 * Voter reveals their vote after deadline
 */
export function RevealVoteComponent() {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');
  const [success, setSuccess] = useState<string>('');

  const [formData, setFormData] = useState({
    proposalId: '',
    voteChoice: '1',
    secretHex: '',
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleVerifyHash = () => {
    try {
      if (!formData.secretHex || !formData.proposalId) {
        setError('Secret and proposal ID required');
        return;
      }

      const secret = hexToUint8Array(formData.secretHex);
      const voteChoice = parseInt(formData.voteChoice);
      const computedHash = computeVoteHash(voteChoice, secret);
      const computedHashHex = uint8ArrayToHex(computedHash);

      setSuccess(`Computed Hash: ${computedHashHex.slice(0, 32)}...`);
      setError('');
    } catch (err: any) {
      setError(err.message || 'Invalid secret format');
    }
  };

  const handleRevealVote = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!publicKey) {
      setError('Wallet not connected');
      return;
    }

    if (!formData.proposalId || !formData.secretHex) {
      setError('Proposal ID and secret required');
      return;
    }

    setLoading(true);

    try {
      // Parse secret
      const secret = hexToUint8Array(formData.secretHex);
      const voteChoice = parseInt(formData.voteChoice);

      if (secret.length !== 32) {
        throw new Error('Secret must be 32 bytes');
      }

      // Get PDAs
      const [proposalPda] = getProposalPDA(parseInt(formData.proposalId));
      const [commitmentPda] = getVoteCommitmentPDA(parseInt(formData.proposalId), publicKey);

      setSuccess(
        `Vote reveal transaction would be sent:\n` +
        `Vote: ${voteChoice === 1 ? 'Yes' : 'No'}\n` +
        `Secret: ${formData.secretHex.slice(0, 16)}...\n` +
        `Commitment PDA: ${commitmentPda.toString().slice(0, 16)}...`
      );

      console.log('Reveal vote transaction would be sent here');
      console.log({
        proposalId: formData.proposalId,
        voteChoice,
        secret: Array.from(secret),
        proposalPda: proposalPda.toString(),
        commitmentPda: commitmentPda.toString(),
      });
    } catch (err: any) {
      setError(err.message || 'Failed to reveal vote');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ border: '1px solid #ccc', padding: '20px', marginBottom: '20px' }}>
      <h2>Reveal Vote (After Deadline)</h2>
      <form onSubmit={handleRevealVote}>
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

        <div style={{ marginBottom: '10px' }}>
          <label>Secret (Hex):</label>
          <textarea
            name="secretHex"
            value={formData.secretHex}
            onChange={handleInputChange}
            placeholder="Paste your stored secret (hex format)"
            style={{ width: '100%', padding: '8px', marginTop: '5px', minHeight: '80px', fontFamily: 'monospace' }}
          />
        </div>

        <div style={{ marginBottom: '10px' }}>
          <button type="button" onClick={handleVerifyHash} style={{ padding: '8px 16px', marginRight: '10px' }}>
            Verify Hash
          </button>
          <button type="submit" disabled={loading || !publicKey} style={{ padding: '8px 16px' }}>
            {loading ? 'Revealing...' : 'Reveal Vote'}
          </button>
        </div>
      </form>

      {error && <p style={{ color: 'red', marginTop: '10px' }}>{error}</p>}
      {success && (
        <pre style={{ color: 'green', marginTop: '10px', whiteSpace: 'pre-wrap' }}>
          {success}
        </pre>
      )}
    </div>
  );
}
