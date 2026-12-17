"use client";

import { IconBrandGithub } from "@tabler/icons-react";
import Image from "next/image";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { openSocialAuth } from "@/lib/social-auth";

export function ProviderButtons({ initialError, callbackURL }: { initialError: string | null; callbackURL: "/dashboard" | "/dashboard/import" | "/device" }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(initialError);

  async function signIn() {
    setPending(true);
    setError(null);
    try {
      await openSocialAuth("google", callbackURL, callbackURL === "/device" ? "/login?next=device" : callbackURL === "/dashboard/import" ? "/login?next=import" : "/login");
    } catch {
      setError("Google sign-in is unavailable. Please try again.");
      setPending(false);
    }
  }

  return (
    <div className="provider-list">
      <Button variant="outline" className="provider-button" onClick={signIn} disabled={pending}>
        <Image src="/google.svg" alt="" width={21} height={21} />
        {pending ? "Opening Google…" : "Continue with Google"}
      </Button>
      <Button variant="outline" className="provider-button" disabled aria-describedby="github-connection-note">
        <IconBrandGithub aria-hidden="true" /> Continue with GitHub
      </Button>
      <p id="github-connection-note" className="auth-note">Connect GitHub from your workspace to select repositories.</p>
      {error && <p role="alert" className="auth-error">{error}</p>}
    </div>
  );
}
