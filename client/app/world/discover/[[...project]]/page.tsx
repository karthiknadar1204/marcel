import { notFound } from "next/navigation";
import { PublicDirectory } from "@/components/world/public-directory";
import "@/styles/world.css";

export const metadata = { title: "Project directory · Marcel World" };

export default async function Page({ params }: { params: Promise<{ project?: string[] }> }) {
  const { project = [] } = await params;
  if (project.length > 1) notFound();
  return <PublicDirectory target={project[0] ?? ""}/>;
}
