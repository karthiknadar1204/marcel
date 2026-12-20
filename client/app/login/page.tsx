import { IconArrowLeft } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { devicePaths } from "@/lib/device-paths";
import { getSession } from "@/lib/api/session";
import { SessionUnavailable } from "@/components/auth/session-unavailable";
import { Wordmark } from "@/components/wordmark";
import { ProviderButtons } from "@/components/auth/provider-buttons";
import "@/styles/auth.css";

export const metadata: Metadata = { title: "Sign in | Marcel" };

export default async function Login({ searchParams }: PageProps<"/login">) {
  const [session, { error, next, project, scopes }] = await Promise.all([getSession(), searchParams]);
  if (session === "unavailable") return <SessionUnavailable />;
  const suffix = next === "import" ? "/import" : "";
  const paths = next === "device" ? devicePaths(project, scopes) : null;
  if (session) redirect(paths?.device ?? `/${session.user.workspaceSlug}${suffix}`);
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
          <ProviderButtons initialError={message} callbackURL={paths?.device ?? `/dashboard${suffix}`}
            errorCallbackURL={paths?.login ?? (next === "import" ? "/login?next=import" : "/login")} />
          <p className="login-legal">
            By continuing, you agree to the <Link href="/terms">Terms of Service</Link>.
            Read our <Link href="/privacy">Privacy Policy</Link> to see how we use your data.
          </p>
        </div>
      </main>
    </div>
  );
}
