"use client";

import { IconLogout } from "@tabler/icons-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function SignOut() {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setPending(true);
    setFailed(false);
    try {
      const response = await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) throw new Error();
      window.location.replace("/login");
    } catch {
      setFailed(true);
      setPending(false);
    }
  }

  return (
    <div className="sign-out">
      <Button className="workspace-button" variant="ghost" disabled={pending} onClick={signOut}>
        <IconLogout size={16} aria-hidden="true" />
        {pending ? "Signing out…" : "Sign out"}
      </Button>
      {failed && <p role="alert">Sign-out failed. Try again.</p>}
    </div>
  );
}
