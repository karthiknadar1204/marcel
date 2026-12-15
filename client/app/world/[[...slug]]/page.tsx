import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WorldLoader } from "@/components/world/loader";
import { backendOrigin } from "@/lib/backend";
import "@/styles/world.css";

export const metadata: Metadata = {
  title: "Marcel World",
  description:
    "Walk through a coastal city of projects. Visit studios, meet other builders or add a project of your own.",
};

export default async function WorldPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  if (slug.length > 1) notFound();
  return (
    <WorldLoader
      target={slug[0] ?? ""}
      origin={new URL(process.env.NEXT_PUBLIC_WORLD_ORIGIN ?? backendOrigin).origin}
    />
  );
}
