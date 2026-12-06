import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SplitTrip | Shared trip expenses",
  description: "Track trip expenses, split costs, and see who owes whom.",
  icons: { icon: "/splittrip.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
