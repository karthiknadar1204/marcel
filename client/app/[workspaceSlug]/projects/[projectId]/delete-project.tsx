"use client";

import { useState, useTransition } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { deleteProject } from "../../project-actions";

export function DeleteProject({ workspace, id, name }: { workspace: string; id: string; name: string }) {
  const [error, setError] = useState("");
  const [pending, startDelete] = useTransition();
  return <AlertDialog>
    <AlertDialogTrigger render={<Button variant="ghost" size="sm" />}>Delete project</AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
        <AlertDialogDescription>This permanently removes the project, published previews, deployments, build jobs and environment variables from Marcel. The GitHub repository stays intact.</AlertDialogDescription>
      </AlertDialogHeader>
      {error && <p role="alert">{error}</p>}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
        <AlertDialogAction variant="destructive" disabled={pending} onClick={() => {
          startDelete(async () => setError(await deleteProject(workspace, id)));
        }}>{pending ? "Deleting…" : "Delete permanently"}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
