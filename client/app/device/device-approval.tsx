"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function DeviceApproval({ workspace }: { workspace: string }) {
  const [code, setCode] = useState("");
  const [production, setProduction] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<"approve" | "deny" | null>(null);

  async function decide(decision: "approve" | "deny") {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/v1/cli/device/decision", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, decision: decision === "approve" && production ? "production" : decision }),
      });
      const data = await response.json();
      if (!response.ok) setError(data.error ?? "Try a new code.");
      else setResult(decision);
    } catch {
      setError("Could not reach Marcel. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (result) return (
    <div className="login-box" role="status">
      <h1>{result === "approve" ? "CLI approved" : "Access denied"}</h1>
      <p className="login-intro">You can close this tab and return to your terminal.</p>
    </div>
  );

  return (
    <div className="login-box">
      <h1>Connect the CLI</h1>
      <p className="login-intro">Allow the CLI to link projects, manage tokens and deploy previews in <strong>{workspace}</strong> for 30 days.</p>
      <form className="provider-list" onSubmit={event => { event.preventDefault(); void decide("approve"); }}>
        <label htmlFor="device-code">Enter the code from your terminal</label>
        <Input id="device-code" className="h-12 text-center font-mono tracking-widest md:text-lg"
          value={code} onChange={event => setCode(event.target.value.toUpperCase())}
          autoComplete="off" spellCheck={false} maxLength={9} placeholder="XXXX-XXXX" required />
        <p className="auth-note">Only enter a code you requested on your own device.</p>
        <label className="flex items-center justify-center gap-2 text-sm">
          <input type="checkbox" checked={production} onChange={event => setProduction(event.target.checked)} />
          Also allow production deployments
        </label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <Button type="submit" size="lg" disabled={pending || code.length < 8}>Authorize CLI</Button>
        <Button type="button" variant="outline" size="lg" disabled={pending || code.length < 8}
          onClick={() => decide("deny")}>Deny access</Button>
      </form>
    </div>
  );
}
