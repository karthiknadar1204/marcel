"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { projectAction } from "@/lib/api/projects";
import { requireWorkspaceUser, sessionError } from "@/lib/api/session";
import type { BuildChange, Rebuild } from "@/types/build";

export async function changeBuild(workspace: string, id: string, input: BuildChange) {
  const user = await requireWorkspaceUser(workspace, "/login");
  if (!user) return sessionError;
  const response = await projectAction(id, "build-settings", input);
  if (response === null || response?.status === 401) redirect("/login");
  if (!response?.ok) return String((await response?.json().catch(() => null))?.error ?? "Couldn’t save build settings.");
  revalidatePath(`/${user.workspaceSlug}/projects/${id}`, "layout");
  return "";
}

export async function rebuildCommit(workspace: string, id: string, input: Rebuild) {
  const user = await requireWorkspaceUser(workspace, "/login");
  if (!user) return sessionError;
  const response = await projectAction(id, "redeploy", input);
  if (response === null || response?.status === 401) redirect("/login");
  const result = await response?.json().catch(() => null);
  if (!response?.ok || !result?.id) return String(result?.error ?? "Couldn’t queue the deployment. Try again.");
  revalidatePath(`/${user.workspaceSlug}`, "layout");
  redirect(`/${user.workspaceSlug}/projects/${id}/deployments/${result.id}`);
}
