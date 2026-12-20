import { IconArrowLeft } from "@tabler/icons-react";
import Link from "next/link";
import { Wordmark } from "@/components/wordmark";
import "@/styles/auth.css";
import "@/styles/legal.css";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="account-shell">
      <header className="account-header">
        <Wordmark />
        <Link className="account-link" href="/"><IconArrowLeft aria-hidden="true" /> Back to home</Link>
      </header>
      <main className="legal">
        <article>{children}</article>
        <footer>
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/terms">Terms of Service</Link>
          <Link href="/login">Sign in</Link>
        </footer>
      </main>
    </div>
  );
}
