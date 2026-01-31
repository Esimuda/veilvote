import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Veil Vote',
  description: 'Private voting on Solana',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
