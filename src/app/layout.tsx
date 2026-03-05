import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SSL Generator",
  description: "Let’s Encrypt certificate generator via DNS-01 (ACME)",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
