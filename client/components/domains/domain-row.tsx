"use client";

import { IconCircleCheck, IconClock, IconRefresh, IconTrash } from "@tabler/icons-react";
import Link from "next/link";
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
import { domainSetup, steps } from "./setup";

type Props = { workspace: string; projectId: string; domain: CustomDomain; primary?: string; productionReady: boolean };

export function DomainRow({ workspace, projectId, domain, primary, productionReady }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<{ message: string; step?: string } | null>(null);
  const [message, setMessage] = useState("");
  const { id, hostname, active, removing } = domain;
  const setup = domainSetup(domain, productionReady);
  const step = removing || active ? undefined : setup.current;
  const wildcard = hostname.startsWith("*.");
  const waiting = removing || (productionReady && domain.verified && !active &&
    ["pending", "pending-validation", "issued", "active"].includes(domain.tls));

  useEffect(() => {
    if (!waiting || pending || open) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      router.refresh();
    }, 30000);
    return () => clearInterval(timer);
  }, [waiting, pending, open, router]);

  function apply(input: DomainChange) {
    setError(null);
    setMessage("");
    start(async () => {
      const problem = await changeDomain(workspace, projectId, input);
      setOpen(false);
      if (problem) setError({ message: problem, step: input.action === "check" ? step : undefined });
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
        {step === "production" ? <Button size="sm" variant="outline" nativeButton={false}
          render={<Link href={`/${workspace}/projects/${projectId}/deployments`} />}>{steps[step].action}</Button>
          : <Button variant="outline" size="sm" disabled={pending} onClick={() => apply({ action: "check", id })}>
            {pending ? <Spinner /> : <IconRefresh />}{step ? steps[step].action : "Refresh"}
          </Button>}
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
      {step && `Step ${setup.order.indexOf(step) + 1} of ${setup.order.length}`}
      {removing && "Removing"}{active && "Connected · HTTPS"}{message && <span> · {message}</span>}
    </div>
    {error && (!error.step || error.step === step) && <p role="alert">{error.message}</p>}
    {!active && <Records domain={domain} setup={setup} />}
    {!wildcard && !domain.primary && (domain.redirect || (active && primary)) && <label>
      Redirect to {primary || "primary domain"} (308)
      <Switch disabled={pending} checked={domain.redirect}
        onCheckedChange={enabled => apply({ action: "redirect", id, enabled })} />
    </label>}
  </article>;
}
