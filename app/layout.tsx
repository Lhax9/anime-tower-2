import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Anime Tower",
  description: "La tua sfida anime, in tempo reale.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="it"><body>{children}</body></html>;
}
