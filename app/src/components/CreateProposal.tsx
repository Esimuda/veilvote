'use client';

import React, { useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { computeVoteHash, generateSecret, uint8ArrayToHex, hexToUint8Array } from '@/utils/crypto';
import { getProposalPDA, getVoteCommitmentPDA } from '@/utils/solana';

/**
 * Create Proposal Component
 * Simple form to create a new voting proposal
 */
export function CreateProposalComponent() {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');
  const [success, setSuccess] = useState<string>('');

  const [formData, setFormData] = useState({
    proposalId: '',
    title: '',
    description: '',
    daysUntilDeadline: 1,
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'daysUntilDeadline' ? parseInt(value) || 1 : value,
    }));
  };

  const handleCreateProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!publicKey) {
      setError('Wallet not connected');
      return;
    }

    if (!formData.proposalId || !formData.title || !formData.description) {
      setError('All fields required');
      return;
    }

    if (formData.title.length > 100) {
      setError('Title must be ≤ 100 characters');
      return;
    }

    if (formData.description.length > 500) {
      setError('Description must be ≤ 500 characters');
      return;
    }

    setLoading(true);

    try {
      // Calculate voting deadline
      const votingDeadline = Math.floor(Date.now() / 1000) + (formData.daysUntilDeadline * 86400);

      // Get proposal PDA
      const [proposalPda] = getProposalPDA(parseInt(formData.proposalId));

      setSuccess(`Proposal would be created at: ${proposalPda.toString()}`);
      console.log('Create proposal transaction would be sent here');
      console.log({
        proposalId: formData.proposalId,
        title: formData.title,
        description: formData.description,
        votingDeadline,
        proposalPda: proposalPda.toString(),
      });
    } catch (err: any) {
      setError(err.message || 'Failed to create proposal');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ border: '1px solid #ccc', padding: '20px', marginBottom: '20px' }}>
      <h2>Create Proposal</h2>
      <form onSubmit={handleCreateProposal}>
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
          <label>Title:</label>
          <input
            type="text"
            name="title"
            value={formData.title}
            onChange={handleInputChange}
            placeholder="Proposal title (max 100 chars)"
            maxLength={100}
            style={{ width: '100%', padding: '8px', marginTop: '5px' }}
          />
        </div>

        <div style={{ marginBottom: '10px' }}>
          <label>Description:</label>
          <textarea
            name="description"
            value={formData.description}
            onChange={handleInputChange}
            placeholder="Description (max 500 chars)"
            maxLength={500}
            style={{ width: '100%', padding: '8px', marginTop: '5px', minHeight: '100px' }}
          />
        </div>

        <div style={{ marginBottom: '10px' }}>
          <label>Days until deadline:</label>
          <input
            type="number"
            name="daysUntilDeadline"
            value={formData.daysUntilDeadline}
            onChange={handleInputChange}
            min="1"
            style={{ width: '100%', padding: '8px', marginTop: '5px' }}
          />
        </div>

        <button type="submit" disabled={loading || !publicKey} style={{ padding: '10px 20px' }}>
          {loading ? 'Creating...' : 'Create Proposal'}
        </button>
      </form>

      {error && <p style={{ color: 'red', marginTop: '10px' }}>{error}</p>}
      {success && <p style={{ color: 'green', marginTop: '10px' }}>{success}</p>}
    </div>
  );
}
