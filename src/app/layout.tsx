import type { Metadata, Viewport } from 'next';
import { Alexandria, IBM_Plex_Sans_Arabic } from 'next/font/google';
import './globals.css';

const display = Alexandria({ subsets: ['arabic', 'latin'], variable: '--font-display' });
const body = IBM_Plex_Sans_Arabic({ subsets: ['arabic', 'latin'], weight: ['400', '500', '600'], variable: '--font-body' });

export const metadata: Metadata = {
  title: 'رحلة الخريج',
  description: 'كل ما يحتاجه الخريج لحفل تخرجه، محطة بعد محطة.',
};

export const viewport: Viewport = { themeColor: '#f5f1fd', viewportFit: 'cover' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
