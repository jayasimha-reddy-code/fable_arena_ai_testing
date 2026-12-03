import type { Metadata, Viewport } from 'next';
import { Barlow_Condensed, Inter, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';
import { Providers } from './providers';

// Placards, view titles and rail band labels only: never a button, a value, or a sentence.
const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: '600',
  display: 'swap',
  variable: '--font-barlow-condensed',
});

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

// Every number, id, hash and amount. Tabular figures are applied in globals.css.
const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  variable: '--font-jetbrains-mono',
});

export const metadata: Metadata = {
  title: { default: 'FABLE · Crash-test arena', template: '%s · FABLE' },
  description:
    'A crash-test arena for AI agents. One deterministic rig, two agent brains, every event on the record.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${barlowCondensed.variable} ${inter.variable} ${jetBrainsMono.variable}`}
    >
      <body className="bg-obsidian-0 text-ink-primary font-sans antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
