import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'LTC Manager',
  description: '療養型病棟向けの経営・人員配置シミュレーターです。',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
