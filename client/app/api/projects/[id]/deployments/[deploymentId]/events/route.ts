import { cookies } from "next/headers";
import { backendOrigin } from "@/lib/backend";

export async function GET(request: Request, context: RouteContext<"/api/projects/[id]/deployments/[deploymentId]/events">) {
  const { id, deploymentId } = await context.params;
  if (![id, deploymentId].every(value => /^[a-f0-9-]{36}$/i.test(value))) return new Response(null, { status: 404 });
  const jar = await cookies();
  const token = jar.get("__Secure-marcel.session_token") ?? jar.get("marcel.session_token");
  if (!token) return new Response(null, { status: 401 });
  const response = await fetch(`${backendOrigin}/api/projects/${id}/deployments/${deploymentId}/events`, {
    cache: "no-store", signal: request.signal,
    headers: {
      Cookie: `${token.name}=${encodeURIComponent(token.value)}`,
      "Last-Event-ID": request.headers.get("last-event-id") ?? "0",
    },
  });
  if (!response.ok) return new Response(null, { status: response.status });
  return new Response(response.body, { headers: {
    "Content-Type": "text/event-stream", "Cache-Control": "private, no-store, no-transform", "X-Accel-Buffering": "no",
  } });
}
