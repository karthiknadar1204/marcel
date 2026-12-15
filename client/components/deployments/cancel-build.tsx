"use client";

import { useState, useTransition } from "react";
import { cancelDeployment } from "@/actions/deployments";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type Props = { workspace: string; projectId: string; deploymentId: string };

export function CancelBuild({ workspace, projectId, deploymentId }: Props) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);

  function confirm() {
    start(async () => {
      const message = await cancelDeployment(workspace, projectId, deploymentId);
      if (message) setError(message);
      else setOpen(false);
    });
  }

  return <AlertDialog open={open} onOpenChange={next => {
    if (pending) return;
    setError("");
    setOpen(next);
  }}>
    <AlertDialogTrigger render={<Button variant="outline" size="sm" />}>Cancel build</AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Cancel this build?</AlertDialogTitle>
        <AlertDialogDescription>
          Deployment {deploymentId.slice(0, 8)} will stop. Your live site will stay online.
        </AlertDialogDescription>
      </AlertDialogHeader>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={pending}>Keep building</AlertDialogCancel>
        <AlertDialogAction variant="destructive" disabled={pending} onClick={confirm}>
          {pending && <Spinner />}Cancel build
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
