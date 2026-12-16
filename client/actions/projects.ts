"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ProjectSettings, ProjectSource } from "@/types/projects";
import { mutateProject } from "@/lib/api/projects";
import { requireWorkspaceUser, sessionError } from "@/lib/api/session";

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
  if (result.deploymentId) redirect(`${path}/projects/${result.id}/deployments/${result.deploymentId}`);
  redirect(`${path}/projects/${result.id}${result.created === false ? "?existing=1" : ""}`);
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
