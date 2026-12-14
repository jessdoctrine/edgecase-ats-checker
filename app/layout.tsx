import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Free ATS Checker, Résumé & Cover Letter Builder | EdgeCase Labs",
  description: "Explainable resume-to-job matching, ATS structure checks, and grounded rewrite guidance.",
  icons: {
    icon: "/edgecase-favicon.png",
    shortcut: "/edgecase-favicon.png",
    apple: "/edgecase-mark.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
