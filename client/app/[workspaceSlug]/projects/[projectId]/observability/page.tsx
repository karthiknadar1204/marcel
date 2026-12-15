import { RuntimeView } from "@/views/runtime";

export const metadata = { title: "Observability | Marcel" };

export default async function Observability({ params }: PageProps<"/[workspaceSlug]/projects/[projectId]/observability">) {
  const { workspaceSlug, projectId } = await params;
  return <RuntimeView workspace={workspaceSlug} id={projectId} view="observability" />;
}
