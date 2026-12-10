import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { AuthProvider } from "@/components/AuthContext";
import { MotionProvider } from "@/components/MotionProvider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PatchPilot — Autonomous Bug-Fixing with HITL Control",
  description: "Autonomous bug-fixing with human-in-the-loop control.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[#F9FAFB] font-sans text-zinc-950 antialiased selection:bg-indigo-100 selection:text-indigo-900">
        <MotionProvider>
          <AuthProvider>
            {children}
            <Toaster richColors position="bottom-right" theme="light" />
          </AuthProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
