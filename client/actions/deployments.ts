"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { DeploymentRequest, ProductionAction } from "@/types/projects";
import { changeRelease, createDeployment, stopDeployment } from "@/lib/api/projects";
import { requireWorkspaceUser, sessionError } from "@/lib/api/session";

export async function deployProject(workspace: string, id: string, input: DeploymentRequest) {
  const user = await requireWorkspaceUser(workspace, "/login");
  if (!user) return sessionError;
  const response = await createDeployment(id, input);
  if (response === null || response?.status === 401) redirect("/login");
  const result = await response?.json().catch(() => null);
  if (!response?.ok || !result?.id) return String(result?.error ?? "Couldn’t confirm the deployment. Try again.");
  const path = `/${user.workspaceSlug}/projects/${id}`;
  revalidatePath(`/${user.workspaceSlug}`);
  revalidatePath(path);
  redirect(`${path}/deployments/${result.id}`);
}

export async function cancelDeployment(workspace: string, projectId: string, deploymentId: string) {
  const user = await requireWorkspaceUser(workspace, "/login");
  if (!user) return sessionError;
  const response = await stopDeployment(projectId, deploymentId);
  if (response === null || response?.status === 401) redirect("/login");
  const result = await response?.json().catch(() => null);
  if (!response?.ok) return String(result?.error ?? "Couldn’t cancel this build. Try again.");
  revalidatePath(`/${user.workspaceSlug}`, "layout");
  return "";
}

export async function updateProduction(workspace: string, id: string, input: ProductionAction) {
  const user = await requireWorkspaceUser(workspace, "/login");
  if (!user) return sessionError;
  const response = await changeRelease(id, input);
  if (response === null || response?.status === 401) redirect("/login");
  const result = await response?.json().catch(() => null);
  const path = `/${user.workspaceSlug}/projects/${id}`;
  if (!response?.ok || !result?.id) return String(result?.error ?? "Couldn’t update production. Refresh and try again.");
  revalidatePath(`/${user.workspaceSlug}`, "layout");
  if (result.queued) redirect(`${path}/deployments/${result.id}`);
  return "";
}
