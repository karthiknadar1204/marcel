"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { DeploymentRequest, ProductionAction, ProjectSettings, ProjectSource } from "@/lib/projects";
import { changeRelease, createDeployment, mutateProject, requireWorkspaceUser, sessionError } from "@/lib/session";

export async function saveProject(workspace: string, id: string | null, input: ProjectSettings | (ProjectSettings & ProjectSource)) {
  const user = await requireWorkspaceUser(workspace, "/login");
  if (!user) return sessionError;
  const response = await mutateProject(id, id === null ? "POST" : "PUT", JSON.stringify(input));
  if (response === null || response?.status === 401) redirect("/login");
  if (!response) return "Couldn’t reach Marcel. Try saving again.";
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.id) return String(result?.error ?? "Couldn’t save this project. Try again.");
  const path = `/${user.workspaceSlug}`;
  revalidatePath(path, "layout");
  redirect(`${path}/projects/${result.id}${result.created === false ? "?existing=1" : ""}`);
}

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

export async function deleteProject(workspace: string, id: string) {
  const user = await requireWorkspaceUser(workspace, "/login");
  if (!user) return sessionError;
  const response = await mutateProject(id, "DELETE");
  if (response === null || response?.status === 401) redirect("/login");
  if (!response?.ok && response?.status !== 404) return "Couldn’t delete this project. Try again.";
  const path = `/${user.workspaceSlug}`;
  revalidatePath(path, "layout");
  redirect(path);
}
