"use client";

import { IconCircleCheck, IconClock, IconRefresh, IconTrash } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { changeDomain } from "@/actions/domain";
import { DomainLink } from "@/components/deployments/domain-link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import type { CustomDomain, DomainChange } from "@/types/domain";
import { Records } from "./records";

function status(domain: CustomDomain) {
  if (domain.removing) return "Removing";
  if (!domain.verified) return "Verify ownership";
  if (domain.active) return "Connected";
  if (!domain.target) return "Configuring";
  if (!domain.routing && (domain.mode === "cloudfront" || domain.tls === "active")) return "DNS pending";
  return "HTTPS pending";
}

type Props = { workspace: string; projectId: string; domain: CustomDomain; primary?: string };

export function DomainRow({ workspace, projectId, domain, primary }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const { id, hostname, active, removing, verified } = domain;
  const wildcard = hostname.startsWith("*.");
  const waiting = removing || (verified && domain.target && !active && ["pending", "pending-validation", "issued", "active"].includes(domain.tls));

  useEffect(() => {
    if (!waiting || error || pending || open) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      router.refresh();
    }, 30000);
    return () => clearInterval(timer);
  }, [waiting, error, pending, open, router]);

  function apply(input: DomainChange) {
    setError("");
    setMessage("");
    start(async () => {
      const problem = await changeDomain(workspace, projectId, input);
      setOpen(false);
      if (problem) setError(problem);
      else if (input.action === "check") setMessage("Checked just now");
    });
  }

  return <article className="workspace-panel custom-domain" aria-label={hostname}>
    <header>
      <div className="custom-identity">
        {active && !wildcard ? <DomainLink url={`https://${hostname}`} /> : <strong>{hostname}</strong>}
        {domain.primary && <span>Primary</span>}
      </div>
      <div className="custom-controls">
        <Button variant="outline" size="sm" disabled={pending} onClick={() => apply({ action: "check", id })}>
          {pending ? <Spinner /> : <IconRefresh />}{verified ? "Refresh" : "Verify"}
        </Button>
        {active && !wildcard && !domain.primary && <Button variant="outline" size="sm" disabled={pending}
          onClick={() => apply({ action: "primary", id })}>Make primary</Button>}
        {!removing && <Dialog open={open} onOpenChange={next => { if (!pending) setOpen(next); }}>
          <DialogTrigger render={<Button disabled={pending} size="icon-sm" variant="ghost" aria-label={`Remove ${hostname}`} />}>
            <IconTrash />
          </DialogTrigger>
          <DialogContent className="border border-neutral-800 bg-neutral-950">
            <DialogHeader><DialogTitle>Remove domain?</DialogTitle>
              <DialogDescription className="wrap-anywhere">Disconnect {hostname} from this project. The generated production URL will stay available.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
              <Button variant="destructive" disabled={pending} onClick={() => apply({ action: "remove", id })}>
                {pending && <Spinner />}Remove domain
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>}
      </div>
    </header>
    <div role="status" className="custom-state">
      {active ? <IconCircleCheck className="text-emerald-400" /> : <IconClock className="text-amber-400" />}
      {status(domain)}{active && " · HTTPS"}{message && <span> · {message}</span>}
    </div>
    {!active && <Records domain={domain} />}
    {!wildcard && !domain.primary && (domain.redirect || (active && primary)) && <label>
      Redirect to {primary || "primary domain"} (308)
      <Switch disabled={pending} checked={domain.redirect}
        onCheckedChange={enabled => apply({ action: "redirect", id, enabled })} />
    </label>}
    {error && <p role="alert">{error}</p>}
  </article>;
}
