import { IconArrowLeft } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Wordmark } from "../wordmark";

export const metadata: Metadata = { title: "Sign in | Marcel" };

export default function Login() {
  return (
    <div className="page-shell">
      <header className="site-header">
        <Wordmark />
      </header>
      <main className="login">
        <h1>Sign in to Marcel</h1>
        <p>Account access is coming soon.</p>
        <Link href="/" className={buttonVariants({ variant: "link", className: "source-link" })}>
          <IconArrowLeft aria-hidden="true" /> Back to home
        </Link>
      </main>
    </div>
  );
}
