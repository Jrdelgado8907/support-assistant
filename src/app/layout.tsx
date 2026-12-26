import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Support assistant",
  description: "Answers approved FAQs by meaning and turns everything else into tickets.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body>
        <header className="top">
          <Link href="/" className="brand">Soporte · Support</Link>
          <nav>
            <Link href="/">Chat</Link>
            <Link href="/tickets">Tickets</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
