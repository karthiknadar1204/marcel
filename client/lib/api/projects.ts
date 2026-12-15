import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { Deployment, DeploymentRequest, ProductionAction, Project, ProjectHistory, ProjectList } from "@/types/projects";
import type { CustomDomain } from "@/types/domain";
import { sessionRequest } from "./request";

function validId(id: string) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) notFound();
  return id;
}

function projectPath(id: string): `/api/projects/${string}` {
  return `/api/projects/${validId(id)}`;
}

export const getProjects = cache(async (query: string): Promise<ProjectList | null> => {
  const params = new URLSearchParams(query);
  params.delete("layout");
  params.set("view", "cards");
  const response = await sessionRequest("/api/projects", params).catch(() => undefined);
  if (response === null || response?.status === 401) redirect("/login");
  if (!response?.ok) return null;
  return response.json();
});

async function projectResource<T>(path: `/api/projects/${string}`, query?: URLSearchParams): Promise<T | null> {
  const response = await sessionRequest(path, query).catch(() => undefined);
  if (response === null || response?.status === 401) redirect("/login");
  if (response?.status === 404) notFound();
  if (!response?.ok) return null;
  return response.json();
}

export const getProject = cache(async (id: string) => {
  return projectResource<Project>(projectPath(id));
});

export function getDomains(id: string) {
  return projectResource<{ custom: CustomDomain[]; production: Project["production"] & { generatedUrl: string }; branches: { branch: string; url: string; deploymentId: string }[] }>(
    `${projectPath(id)}/domains`,
  );
}

export function getHistory(id: string, query: string) {
  return projectResource<ProjectHistory>(`${projectPath(id)}/history`, new URLSearchParams(query));
}

export function changeRelease(id: string, input: ProductionAction) {
  return sessionRequest(`${projectPath(id)}/production`, undefined, {
    method: "POST", body: JSON.stringify(input),
  }).catch(() => undefined);
}

export function getDeployment(projectId: string, deploymentId: string) {
  return projectResource<Deployment>(`${projectPath(projectId)}/deployments/${validId(deploymentId)}`);
}

export function stopDeployment(id: string, deploymentId: string) {
  return sessionRequest(`${projectPath(id)}/deployments/${validId(deploymentId)}/cancel`, undefined, {
    method: "POST", body: "{}",
  }).catch(() => undefined);
}

export function projectAction(id: string, action: "build-settings" | "redeploy" | "domains", input: object) {
  return sessionRequest(`${projectPath(id)}/${action}`, undefined, {
    method: "POST", body: JSON.stringify(input),
  }).catch(() => undefined);
}

export function createDeployment(id: string, input: DeploymentRequest) {
  return sessionRequest(`${projectPath(id)}/deployments`, undefined, {
    method: "POST", body: JSON.stringify(input),
  }).catch(() => undefined);
}

export function mutateProject(id: string | null, method: "POST" | "PUT" | "DELETE", body?: string) {
  const path = id === null ? "/api/projects" : projectPath(id);
  return sessionRequest(path, undefined, { method, body }).catch(() => undefined);
}
