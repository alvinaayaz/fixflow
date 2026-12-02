import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FIXFLOW — Business Data Intelligence",
  description: "Investigate business CSV data with clear, evidence-backed quality findings.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
