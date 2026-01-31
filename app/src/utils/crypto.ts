import { createHash } from 'crypto';

/**
 * Compute vote hash locally (off-chain)
 * hash = Hash(vote_choice || secret)
 * 
 * @param voteChoice - 0 (No) or 1 (Yes)
 * @param secret - 32 random bytes
 * @returns Uint8Array hash
 */
export function computeVoteHash(voteChoice: number, secret: Uint8Array): Uint8Array {
  if (voteChoice !== 0 && voteChoice !== 1) {
    throw new Error('Vote choice must be 0 or 1');
  }
  
  if (secret.length !== 32) {
    throw new Error('Secret must be 32 bytes');
  }

  // Concatenate vote_choice (1 byte) + secret (32 bytes)
  const data = Buffer.concat([
    Buffer.from([voteChoice]),
    Buffer.from(secret),
  ]);

  // Compute SHA256 hash
  return new Uint8Array(createHash('sha256').update(data).digest());
}

/**
 * Generate a random 32-byte secret
 * @returns Uint8Array random secret
 */
export function generateSecret(): Uint8Array {
  if (typeof window !== 'undefined') {
    // Browser environment
    return crypto.getRandomValues(new Uint8Array(32));
  } else {
    // Node.js environment
    const crypto = require('crypto');
    return new Uint8Array(crypto.randomBytes(32));
  }
}

/**
 * Convert Uint8Array to hex string
 */
export function uint8ArrayToHex(arr: Uint8Array): string {
  return Array.from(arr)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Convert hex string to Uint8Array
 */
export function hexToUint8Array(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substr(i, 2), 16);
  }
  return bytes;
}
