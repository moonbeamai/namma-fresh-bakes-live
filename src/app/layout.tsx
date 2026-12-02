import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Namma Fresh Bakes — Voice Ops & Khata Console",
  description:
    "Material 3 operations dashboard for Namma Fresh Bakes Bengaluru: B2B credit ledger, inventory, supplier stock-in, owner approvals, and voice command telemetry.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-[#F8F9FA] text-[#202124] font-sans selection:bg-[#D2E3FC] selection:text-[#174EA6]">
        {children}
      </body>
    </html>
  );
}
