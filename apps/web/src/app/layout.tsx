import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Construction Platform — UK Residential Project Hub",
  description: "Guided residential construction management for homeowners and professionals.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
