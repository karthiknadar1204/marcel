import { IconArrowLeft } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/api/session";
import { SessionUnavailable } from "@/components/auth/session-unavailable";
import { Wordmark } from "@/components/wordmark";
import { ProviderButtons } from "@/components/auth/provider-buttons";
import "@/styles/auth.css";

export const metadata: Metadata = { title: "Sign in | Marcel" };

export default async function Login({ searchParams }: PageProps<"/login">) {
  const [session, { error, next }] = await Promise.all([getSession(), searchParams]);
  if (session === "unavailable") return <SessionUnavailable />;
  const suffix = next === "import" ? "/import" : "";
  if (session) redirect(next === "device" ? "/device" : `/${session.user.workspaceSlug}${suffix}`);
  const message = error === "access_denied" ? "Sign-in was canceled. You can try again." :
    error ? "Sign-in didn’t finish. Please try again." : null;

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
          <ProviderButtons initialError={message} callbackURL={next === "device" ? "/device" : `/dashboard${suffix}`} />
        </div>
      </main>
    </div>
  );
}
