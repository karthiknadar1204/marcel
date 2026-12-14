import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";

export async function GET() {
  const user = await requireUser("/login");
  redirect(`/${user.workspaceSlug}`);
}
