"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Wordmark } from "@/components/wordmark";
import "@/styles/auth.css";

export function SessionUnavailable() {
  const router = useRouter();
  const [pending, start] = useTransition();

  return <div className="account-shell">
    <header className="account-header"><Wordmark /></header>
    <main className="login-center">
      <div className="login-box">
        <h1>Connection interrupted</h1>
        <p role="alert" className="login-intro">Marcel couldn’t check your session. Try again in a moment.</p>
        <Button className="mt-6" disabled={pending} onClick={() => start(() => router.refresh())}>
          {pending ? <><Spinner />Checking session…</> : "Try again"}
        </Button>
      </div>
    </main>
  </div>;
}
