import type { Metadata } from 'next';
import { WalletSetup } from '@/components/WalletSetup';
import { VotingInterface } from '@/components/VotingInterface';

export const metadata: Metadata = {
  title: 'Veil Vote - Private Solana Voting',
  description: 'Secure, private voting on Solana using commit-reveal scheme',
};

export default function Home() {
  return (
    <main>
      <WalletSetup>
        <VotingInterface />
      </WalletSetup>
    </main>
  );
}
