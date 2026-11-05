import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'LeadAgent — Real Estate Admin Dashboard',
  description: 'Real Estate Lead Conversion Agent for the Indian Market',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap"
        />
      </head>
      <body className="bg-gray-50 text-gray-900 antialiased font-sans">{children}</body>
    </html>
  );
}
