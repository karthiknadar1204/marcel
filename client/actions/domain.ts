"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { projectAction } from "@/lib/api/projects";
import { requireWorkspaceUser, sessionError } from "@/lib/api/session";
import type { DomainChange } from "@/types/domain";

export async function changeDomain(workspace: string, id: string, input: DomainChange) {
  const user = await requireWorkspaceUser(workspace, "/login");
  if (!user) return sessionError;
  const response = await projectAction(id, "domains", input);
  if (response === null || response?.status === 401) redirect("/login");
  if (!response?.ok) {
    const body = await response?.json().catch(() => null);
    if (input.action === "check") revalidatePath(`/${user.workspaceSlug}/projects/${id}/domains`);
    return String(body?.error ?? "Couldn’t update this domain. Try again.");
  }
  revalidatePath(`/${user.workspaceSlug}`, "layout");
  return "";
}
