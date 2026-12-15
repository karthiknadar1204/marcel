"use client";

import { IconGitCommit, IconRefresh } from "@tabler/icons-react";
import { useRef, useState, useTransition } from "react";
import { rebuildCommit } from "@/actions/build";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import type { DeploymentSummary } from "@/types/projects";

type Props = { workspace: string; projectId: string; deployment: DeploymentSummary; autoAssign: boolean };
const options = [
  { value: "preview", label: "Preview" },
  { value: "staged", label: "Stage production" },
  { value: "production", label: "Production" },
] as const;

export function Redeploy({ workspace, projectId, deployment, autoAssign }: Props) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<typeof options[number]["value"]>(
    deployment.environment === "production" && !autoAssign ? "staged" : deployment.environment,
  );
  const [restore, setRestore] = useState(true);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const request = useRef<string | null>(null);
  const items = options.filter(item => autoAssign || item.value !== "production");

  function submit() {
    const requestId = request.current ??= crypto.randomUUID();
    setError("");
    start(async () => setError(await rebuildCommit(workspace, projectId, {
      requestId, deploymentId: deployment.id, restoreCache: restore,
      environment: target === "preview" ? "preview" : "production", stageOnly: target === "staged",
    })));
  }

  return <Dialog open={open} onOpenChange={next => { if (!pending) setOpen(next); }}>
    <DialogTrigger render={<Button variant="outline" size="sm" />}><IconRefresh />Redeploy</DialogTrigger>
    <DialogContent className="border border-neutral-800 bg-neutral-950">
      <DialogHeader><DialogTitle>Redeploy</DialogTitle>
        <DialogDescription>Rebuild this commit with its original build settings, current checks and current environment variables.</DialogDescription>
      </DialogHeader>
      <div className="flex min-w-0 items-center gap-2 rounded-md border border-neutral-800 p-3 text-sm">
        <IconGitCommit className="size-4 shrink-0" /><code>{deployment.commitSha.slice(0, 7)}</code>
        <span className="truncate text-neutral-400">{deployment.commitMessage}</span>
      </div>
      <Select disabled={pending} items={items} value={target} onValueChange={value => {
        if (value) { request.current = null; setTarget(value); }
      }}>
        <SelectTrigger className="w-full" aria-label="Deployment environment"><SelectValue /></SelectTrigger>
        <SelectContent>{items.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
      </Select>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={restore} disabled={pending} onCheckedChange={value => { request.current = null; setRestore(value); }} />
        Use existing build cache
      </label>
      <p className="text-sm text-neutral-400">{target === "production" ? "A successful build will replace the live release." :
        target === "staged" ? "Review the production build before promoting it." : "The production URL will stay unchanged."}</p>
      {error && <p role="alert" className="setup-error">{error}</p>}
      <DialogFooter>
        <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
        <Button disabled={pending} onClick={submit}>{pending && <Spinner />}Redeploy</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
