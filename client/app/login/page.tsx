import { IconArrowLeft } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSession } from "@/lib/session";
import { Wordmark } from "../wordmark";
import { ProviderButtons } from "./provider-buttons";
import "../auth.css";

export const metadata: Metadata = { title: "Sign in | Marcel" };

async function LoginOptions({ searchParams }: PageProps<"/login">) {
  if (await getSession()) redirect("/dashboard");
  const { error } = await searchParams;
  const message = error === "access_denied" ? "Sign-in was canceled. You can try again." :
    error ? "Sign-in didn’t finish. Please try again." : null;
  return <ProviderButtons initialError={message} />;
}

export default function Login(props: PageProps<"/login">) {
  return (
    <div className="account-shell">
      <header className="account-header">
        <Wordmark />
        <Link className="account-link" href="/"><IconArrowLeft aria-hidden="true" /> Back to home</Link>
      </header>
      <main className="login-center">
        <div className="login-box">
          <h1>Sign in to Marcel</h1>
          <p className="login-intro">Continue to your workspace.</p>
          <Suspense fallback={<p role="status">Loading sign-in options…</p>}>
            <LoginOptions {...props} />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
