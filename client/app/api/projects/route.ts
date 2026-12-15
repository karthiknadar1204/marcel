import { getProjects } from "@/lib/api/projects";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.slice(0, 120) ?? "";
  const result = await getProjects(new URLSearchParams({ q }).toString());
  if (!result) return new Response(null, { status: 503 });
  return Response.json({
    projects: result.projects.map(({ id, name, framework }) => ({ id, name, framework })),
    hasMore: result.hasMore,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
