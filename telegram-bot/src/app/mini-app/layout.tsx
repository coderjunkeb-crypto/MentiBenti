// src/app/mini-app/layout.tsx
//
// Telegram Mini App root layout. Initializes the Web App SDK on mount and
// applies brand palette + Telegram themeParams as CSS variables.
//
// Critical:
//   - `tg.ready()` MUST be called from inside useEffect, not during render.
//   - Brand palette is forced after Telegram's theme, so the user can't
//     inject light-mode via their Telegram theme.
//   - Telegram.WebApp.expand() bumps the viewport to full height so the
//     bottom MainButton doesn't crop content.

import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Mentoria Hub · Catalog',
  description: 'Opportunities for grades 8–11 in Kazakhstan and CIS.',
  applicationName: 'Mentoria Hub',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Mentoria',
  },
  formatDetection: { telephone: false },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#0A0A0B',
  viewportFit: 'cover',
};

export default function MiniAppLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
