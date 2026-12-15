"use client";

import {
  IconArrowLeft, IconChartLine, IconCube, IconLayoutDashboard, IconListDetails,
  IconMenu2, IconSettings, IconEye, IconScan, IconVariable, IconWorld,
} from "@tabler/icons-react";
import Link from "next/link";
import { RuntimeSidebar, type ReleaseOption } from "@/components/runtime/filters";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const sections = [
  { slug: "", name: "Overview", icon: IconLayoutDashboard },
  { slug: "/deployments", name: "Deployments", icon: IconCube },
  { slug: "/logs", name: "Logs", icon: IconListDetails },
  { slug: "/traces", name: "Traces", icon: IconScan },
  { slug: "/observability", name: "Observability", icon: IconEye },
  { slug: "/analytics", name: "Analytics", icon: IconChartLine },
  { slug: "/domains", name: "Domains", icon: IconWorld },
  { slug: "/environment", name: "Environment variables", icon: IconVariable },
  { slug: "/settings", name: "Settings", icon: IconSettings },
];

function ProjectLinks({ workspace, id, close }: { workspace: string; id: string; close?: () => void }) {
  const path = usePathname();
  const root = `/${workspace}/projects/${id}`;
  return <nav className="project-links" aria-label="Project">
    <Link href={`/${workspace}`} onClick={close}><IconArrowLeft />All projects</Link>
    {sections.map(({ slug, name, icon: Icon }) => {
      const current = (slug === "/logs" && path === root + "/build-logs") || path === root + slug || (slug !== "" && path.startsWith(root + slug + "/"));
      return <Link key={slug} className={slug === "/domains" ? "nav-divider" : undefined} href={root + slug} aria-current={current ? "page" : undefined} onClick={close}>
        <Icon aria-hidden="true" />{name}
      </Link>;
    })}
  </nav>;
}

export function ProjectNavigation(props: { workspace: string; id: string; releases: ReleaseOption[] }) {
  const path = usePathname();
  const root = `/${props.workspace}/projects/${props.id}`;
  const view = path === root + "/logs" ? "logs" : path === root + "/traces" ? "traces" : null;
  return <aside className="project-sidebar">
    {view ? <RuntimeSidebar root={root} view={view} releases={props.releases} /> : <ProjectLinks {...props} />}
  </aside>;
}

export function ProjectDrawer(props: { workspace: string; id: string }) {
  const [open, setOpen] = useState(false);
  return <Sheet open={open} onOpenChange={setOpen}>
    <SheetTrigger aria-label="Project navigation" render={<Button className="project-drawer" size="icon" variant="ghost" />}>
      <IconMenu2 />
    </SheetTrigger>
    <SheetContent side="left" className="max-w-72 bg-black">
      <SheetTitle className="px-5 pt-4">Project</SheetTitle>
      <ProjectLinks {...props} close={() => setOpen(false)} />
    </SheetContent>
  </Sheet>;
}
