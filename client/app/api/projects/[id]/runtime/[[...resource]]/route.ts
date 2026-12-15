import { sessionRequest } from "@/lib/api/request";

export async function GET(request: Request, context: RouteContext<"/api/projects/[id]/runtime/[[...resource]]">) {
  const { id, resource = [] } = await context.params;
  const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
  const [child] = resource;
  if (!uuid.test(id) || resource.length > 1 || (child && child !== "events" && child !== "cdn" && !uuid.test(child))) {
    return new Response(null, { status: 404 });
  }
  const path = `/api/projects/${id}/runtime${child ? "/" + child : ""}` as const;
  const response = await sessionRequest(path, new URL(request.url).searchParams, undefined, request.signal)
    .catch(() => undefined);
  if (!response?.ok) return new Response(null, { status: response === null ? 401 : response?.status ?? 503 });
  return new Response(response.body, { headers: {
    "Cache-Control": "private, no-store, no-transform",
    "X-Accel-Buffering": "no",
    "Content-Type": child === "events" ? "text/event-stream" : "application/json",
  } });
}
