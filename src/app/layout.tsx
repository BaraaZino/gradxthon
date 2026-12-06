import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'رحلة الخريج | Graduate Journey',
  description: 'بوابتك الإرشادية لحفل التخرج، خطوة بخطوة.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl"><body>{children}</body></html>;
}
