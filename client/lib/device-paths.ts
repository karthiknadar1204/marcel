import { notFound } from "next/navigation";

export function devicePaths(project: string | string[] | undefined) {
  if (project === undefined) return { device: "/device", login: "/login?next=device" };
  if (typeof project !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(project)) notFound();
  return { device: "/device?project=" + project, login: "/login?next=device&project=" + project, projectId: project };
}
