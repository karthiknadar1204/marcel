"use client";

import { useRef, useState, useTransition } from "react";
import { IconArrowUpRight, IconPlayerPlay, IconRestore } from "@tabler/icons-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Production, ProductionAction } from "@/types/projects";
import { updateProduction } from "@/actions/deployments";

type Props = {
  workspace: string;
  projectId: string;
  label?: string;
  production: Production;
} & (
  | { action: "resume" }
  | { action: "rollback" | "promote"; target: { id: string; commitSha: string }; rebuild: boolean }
);

export function ReleaseAction(props: Props) {
  const { workspace, projectId, production, action } = props;
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const requestId = useRef<string | null>(null);
  const rollback = action === "rollback";
  const resume = action === "resume";
  const label = resume ? "Resume" : rollback ? "Roll back" : "Promote";
  const Icon = resume ? IconPlayerPlay : rollback ? IconRestore : IconArrowUpRight;
  const description = resume
    ? "Future production deployments will go live automatically. The current release stays live."
    : rollback
      ? "Switch traffic immediately without rebuilding. Automatic production updates will pause."
      : props.rebuild
        ? "Rebuild this commit with production environment variables. Traffic switches only after the new build passes its checks."
        : "Switch traffic to this production build immediately. No rebuild is needed.";

  function confirm() {
    if (pending) return;
    const revision = production.revision;
    const input: ProductionAction = resume ? { action, revision } : rollback
      ? { action, revision, deploymentId: props.target.id }
      : { action, revision, deploymentId: props.target.id, requestId: requestId.current ??= crypto.randomUUID() };
    setError("");
    start(async () => {
      const message = await updateProduction(workspace, projectId, input);
      if (message) setError(message);
      else setOpen(false);
    });
  }

  return <AlertDialog open={open} onOpenChange={next => {
    if (pending) return;
    setOpen(next);
    setError("");
  }}>
    <AlertDialogTrigger render={<Button size="sm" variant={action === "promote" && !props.label ? "default" : "outline"} />}>
      <Icon aria-hidden="true" />{props.label ?? label}
    </AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{resume ? "Resume automatic updates?" : rollback ? "Roll back production?" : "Promote to production?"}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
      </AlertDialogHeader>
      <dl className="grid gap-2 rounded-lg border p-3 text-sm">
        <div><dt className="text-muted-foreground">Production URL</dt>
          <dd className="break-all">{new URL(production.url).host}</dd></div>
        <div className="flex justify-between"><dt>Live commit</dt>
          <dd><code>{production.current?.commitSha.slice(0, 7) ?? "None"}</code></dd></div>
        {!resume && <div className="flex justify-between"><dt>Target commit</dt>
          <dd><code>{props.target.commitSha.slice(0, 7)}</code></dd></div>}
        {!resume && <div className="flex justify-between"><dt>Target deployment</dt>
          <dd><code>{props.target.id.slice(0, 8)}</code></dd></div>}
      </dl>
      {!resume && production.pendingId && <p className="text-sm text-muted-foreground">
        The pending build will keep its own URL and won’t replace this release.
      </p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
        <AlertDialogAction disabled={pending} onClick={confirm}>
          {pending && <Spinner />}{label}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
