"use client";

import { useState, useTransition } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { deleteProject } from "@/actions/projects";

type Props = { workspace: string; id: string; name: string; domains: string[] };

export function DeleteProject({ workspace, id, name, domains }: Props) {
  const [error, setError] = useState("");
  const [pending, startDelete] = useTransition();
  return <AlertDialog onOpenChange={open => { if (open) setError(""); }}>
    <AlertDialogTrigger render={<Button variant="ghost" size="sm" />}>Delete project</AlertDialogTrigger>
    <AlertDialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto">
      <AlertDialogHeader className="place-items-start text-left">
        <AlertDialogTitle className="wrap-anywhere">Delete {name}?</AlertDialogTitle>
        <AlertDialogDescription>
          This permanently deletes the project, deployments, environment variables and analytics.
          Your GitHub repository stays intact.
        </AlertDialogDescription>
      </AlertDialogHeader>
      {domains?.length > 0 && <div className="grid min-w-0 gap-2 text-sm">
        <p>Marcel will automatically disconnect {domains.length === 1 ? "this domain" : `all ${domains.length} domains`}.</p>
        <ul aria-label="Domains to disconnect" className="max-h-32 divide-y overflow-y-auto rounded-md border bg-background px-3 py-1 font-mono text-xs leading-5">
          {domains.map(hostname => <li key={hostname} className="wrap-anywhere py-1">{hostname}</li>)}
        </ul>
        <p className="text-muted-foreground">DNS records at your provider will stay unchanged.</p>
      </div>}
      {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
        <AlertDialogAction variant="destructive" disabled={pending} onClick={() => {
          setError("");
          startDelete(async () => setError(await deleteProject(workspace, id)));
        }}>{pending ? <><Spinner />Deleting…</> : "Delete permanently"}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
