import type { Metadata } from 'next';
import { IBM_Plex_Sans_Arabic, Poppins } from 'next/font/google';
import './globals.css';

// KFUPM's brand typefaces: Poppins for English; IBM Plex Sans Arabic stands in for Hacen Tunisia, which is not a web font
const en = Poppins({ subsets: ['latin'], weight: ['300', '400', '500', '600', '700'], variable: '--font-en', display: 'swap' });
const ar = IBM_Plex_Sans_Arabic({ subsets: ['arabic'], weight: ['300', '400', '500', '600', '700'], variable: '--font-ar', display: 'swap' });

export const metadata: Metadata = {
  title: 'رحلة الخريج | Graduate Journey',
  description: 'بوابتك الإرشادية لحفل التخرج، خطوة بخطوة.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl" className={`${en.variable} ${ar.variable}`}><body>{children}</body></html>;
}
