import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Mentoria Hub \u00b7 Bot',
  description: 'Telegram bridge for Mentoria Hub.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
