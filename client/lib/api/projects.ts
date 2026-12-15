import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { Deployment, DeploymentRequest, ProductionAction, Project, ProjectHistory, ProjectList } from "@/types/projects";
import { sessionRequest } from "./request";

function validId(id: string) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) notFound();
  return id;
}

function projectPath(id: string): `/api/projects/${string}` {
  return `/api/projects/${validId(id)}`;
}

export const getProjects = cache(async (page: number): Promise<ProjectList | null> => {
  const response = await sessionRequest("/api/projects", new URLSearchParams({ page: String(page) })).catch(() => undefined);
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

export function getProject(id: string) {
  return projectResource<Project>(projectPath(id));
}

export function getHistory(id: string, view: ProjectHistory["view"], page: number) {
  return projectResource<ProjectHistory>(`${projectPath(id)}/history`, new URLSearchParams({ view, page: String(page) }));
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

export function createDeployment(id: string, input: DeploymentRequest) {
  return sessionRequest(`${projectPath(id)}/deployments`, undefined, {
    method: "POST", body: JSON.stringify(input),
  }).catch(() => undefined);
}

export function mutateProject(id: string | null, method: "POST" | "PUT" | "DELETE", body?: string) {
  const path = id === null ? "/api/projects" : projectPath(id);
  return sessionRequest(path, undefined, { method, body }).catch(() => undefined);
}
