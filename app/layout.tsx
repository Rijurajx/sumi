import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sumi — Floating Ink",
  description: "A quiet digital suminagashi studio.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
