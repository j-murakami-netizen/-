import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '均くん - 療養型病棟経営ダッシュボード',
  description: '療養型病棟向けの経営・人員配置シミュレーター「均くん」です。',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang='ja'>
      <body>{children}</body>
    </html>
  );
}
