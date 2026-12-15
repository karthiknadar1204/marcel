import { redirect } from "next/navigation";
import { requireUser, sessionUnavailableResponse } from "@/lib/api/session";

export async function GET() {
  const user = await requireUser("/login");
  if (!user) return sessionUnavailableResponse();
  redirect(`/${user.workspaceSlug}`);
}
