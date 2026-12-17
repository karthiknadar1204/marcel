"use client";

import { permissions, type Permission } from "@/lib/device-paths";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function DeviceApproval({ workspace, project, scopes }: { workspace: string; scopes?: Permission[]; project?: { id: string; name: string } }) {
  const [code, setCode] = useState("");
  const [production, setProduction] = useState(false);
  const [revenue, setRevenue] = useState(false);
  const [domains, setDomains] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<"approve" | "deny" | null>(null);

  async function decide(decision: "approve" | "deny") {
    setPending(true);
    setError("");
    try {
      const grant = production ? "production" : "approve";
      const access = domains ? (production ? "production-domains" : "domains") : grant;
      const response = await fetch("/api/v1/cli/device/decision", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, scopes, revenue, projectId: project?.id, decision: decision === "deny" ? "deny" : access }),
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
      {project && scopes ? (
        <>
          <p className="login-intro">Allow these actions on <strong>{workspace}/{project.name}</strong> for one hour.</p>
          <ul className="mt-5 divide-y rounded-lg border px-4 text-left text-sm">
            {scopes.map(scope => <li className="py-2" key={scope}>{permissions[scope]}</li>)}
          </ul>
        </>
      ) : <p className="login-intro">{project
        ? <>Allow the CLI to deploy previews and manage preview variables for <strong>{workspace}/{project.name}</strong> for one hour.</>
        : <>Allow the CLI to link projects, manage tokens, deploy previews and edit preview variables in <strong>{workspace}</strong> for 30 days.</>} The CLI can read domain settings, variable names, build and runtime logs, traces, metrics and traffic analytics, and set up preview analytics.</p>}
      <form className="provider-list" onSubmit={event => { event.preventDefault(); void decide("approve"); }}>
        <label htmlFor="device-code">Enter the code from your terminal</label>
        <Input id="device-code" className="h-12 text-center font-mono tracking-widest md:text-lg"
          value={code} onChange={event => setCode(event.target.value.toUpperCase())}
          autoComplete="off" spellCheck={false} maxLength={9} placeholder="XXXX-XXXX" required />
        <p className="auth-note">Only enter a code you requested on your own device.</p>
        {!scopes && <fieldset className="grid gap-3 text-left text-sm">
          <legend className="mb-2 text-muted-foreground">Additional permissions</legend>
          <label className="flex items-start gap-2">
            <input className="mt-1" type="checkbox" checked={production} onChange={event => setProduction(event.target.checked)} />
            Also allow production releases, rollbacks, variable changes and analytics setup
          </label>
          <label className="flex items-start gap-2">
            <input className="mt-1" type="checkbox" checked={domains} onChange={event => setDomains(event.target.checked)} />
            Also allow connecting, redirecting and removing domains
          </label>
          <label className="flex items-start gap-2">
            <input className="mt-1" type="checkbox" checked={revenue} onChange={event => setRevenue(event.target.checked)} />
            Also allow reading revenue and payment metrics
          </label>
        </fieldset>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <Button type="submit" size="lg" disabled={pending || code.length < 8}>Authorize CLI</Button>
        <Button type="button" variant="outline" size="lg" disabled={pending || code.length < 8}
          onClick={() => decide("deny")}>Deny access</Button>
      </form>
    </div>
  );
}
