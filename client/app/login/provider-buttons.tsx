"use client";

import { IconBrandGithub } from "@tabler/icons-react";
import Image from "next/image";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function ProviderButtons({ initialError, callbackURL }: { initialError: string | null; callbackURL: "/dashboard" | "/dashboard/import" }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(initialError);

  async function signIn() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "google",
          callbackURL,
          errorCallbackURL: callbackURL === "/dashboard/import" ? "/login?next=import" : "/login",
          disableRedirect: true,
        }),
      });
      if (!response.ok) throw new Error();
      const { url } = await response.json();
      if (typeof url !== "string" || new URL(url).origin !== "https://accounts.google.com") throw new Error();
      window.location.assign(url);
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
      <Button variant="outline" className="provider-button" disabled aria-describedby="github-availability">
        <IconBrandGithub aria-hidden="true" /> Continue with GitHub
      </Button>
      <p id="github-availability" className="auth-note">GitHub sign-in is coming soon.</p>
      {error && <p role="alert" className="auth-error">{error}</p>}
    </div>
  );
}
