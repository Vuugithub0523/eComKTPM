import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'eCom KTPM',
  description: 'Modular monolith e-commerce application',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
