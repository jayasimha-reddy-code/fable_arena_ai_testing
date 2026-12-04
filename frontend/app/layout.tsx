import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { AppNav } from '@/components/shell/AppNav';
import './globals.css';
import { Providers } from './providers';

// UI and display face. Headlines track at -0.03em in globals.css.
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-jakarta',
});

// Every number, id, hash and amount. Tabular figures are applied in globals.css.
const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  variable: '--font-jetbrains-mono',
});

export const metadata: Metadata = {
  title: { default: 'FABLE · Crash-test studio for AI agents', template: '%s · FABLE' },
  description:
    'Crash-test AI agents before they break reality. A Naive agent and a Hardened agent run the same 20 real travel disasters, side by side, with every event on the record.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${jetBrainsMono.variable}`}>
      <body
        className="bg-canvas text-ink-primary font-sans antialiased"
        // In development the Next.js indicator sits at the bottom-left; bottom bars pad by --dev-inset.
        data-dev-inset={process.env.NODE_ENV === 'development' ? '' : undefined}
      >
        <Providers>
          <AppNav />
          {children}
        </Providers>
      </body>
    </html>
  );
}
