"use client";

import { IconPlus } from "@tabler/icons-react";
import { useState, useTransition } from "react";
import { changeDomain } from "@/actions/domain";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";

export function AddDomain({ workspace, projectId }: { workspace: string; projectId: string }) {
  const [open, setOpen] = useState(false);
  const [serving, setServing] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  function submit(data: FormData) {
    const hostname = String(data.get("hostname") ?? "").trim();
    setError("");
    start(async () => {
      const message = await changeDomain(workspace, projectId, {
        action: "add", hostname, mode: serving ? "self-hosted" : "cloudfront",
      });
      if (message) setError(message);
      else setOpen(false);
    });
  }

  return <Dialog open={open} onOpenChange={next => {
    if (pending) return;
    setOpen(next);
    setError("");
    setServing(false);
  }}>
    <DialogTrigger render={<Button />}><IconPlus />Add domain</DialogTrigger>
    <DialogContent className="border border-neutral-800 bg-neutral-950 sm:max-w-md">
      <DialogHeader><DialogTitle>Add domain</DialogTitle>
        <DialogDescription>Connect a domain you own to the production deployment.</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={event => { event.preventDefault(); submit(new FormData(event.currentTarget)); }}>
        <label className="grid gap-2 font-medium">Domain
          <Input name="hostname" placeholder="www.example.com" required disabled={pending} maxLength={253}
            autoCapitalize="none" autoComplete="off" spellCheck={false} className="h-9 font-normal" />
        </label>
        <div>
          <label className="flex items-center justify-between gap-2">This domain already serves traffic
            <Switch checked={serving} onCheckedChange={setServing} disabled={pending} />
          </label>
          <p className="mt-1 text-xs leading-relaxed text-neutral-400">{serving
            ? "Set up a temporary validation redirect on your current host. Switch DNS after HTTPS is ready."
            : "Verify ownership with a TXT record. Marcel will show the remaining DNS records before you switch traffic."}</p>
        </div>
        {error && <p className="text-sm text-red-300" role="alert">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="submit" disabled={pending}>{pending && <Spinner />}Add domain</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
