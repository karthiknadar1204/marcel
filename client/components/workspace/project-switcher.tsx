"use client";

import { IconCheck, IconSelector, IconPlus } from "@tabler/icons-react";
import Link from "next/link";
import { useState, useEffect } from "react";
import useSWR from "swr";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectIcon } from "@/components/projects/project-icon";
import type { ProjectCard } from "@/types/projects";

async function loadProjects([url]: [string, string]): Promise<{ projects: Pick<ProjectCard, "id" | "name" | "framework">[]; hasMore: boolean }> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok || response.redirected) throw new Error("Unable to load projects");
  return response.json();
}

function Choices({ workspace, id, close }: { workspace: string; id: string; close: () => void }) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const { data, error, mutate } = useSWR([`/api/projects?q=${encodeURIComponent(search)}`, workspace], loadProjects,
    { revalidateOnFocus: false, shouldRetryOnError: false });
  return <>
    <Input placeholder="Find a project" aria-label="Find a project" value={query} maxLength={120} onChange={e => setQuery(e.target.value)} />
    <div className="switcher-list">
      {error ? <button onClick={() => mutate()}>Couldn’t load projects. Retry</button> :
        !data || query.trim() !== search ? <Skeleton className="h-9" /> :
        data.projects.length === 0 ? <p>No matching projects</p> :
        data.projects.map(project => <Link key={project.id} href={`/${workspace}/projects/${project.id}`} onClick={close}>
          <ProjectIcon framework={project.framework} /><span className="truncate">{project.name}</span>
          {project.id === id && <IconCheck className="ml-auto" />}
        </Link>)}
      {data?.hasMore && <Link href={`/${workspace}?q=${encodeURIComponent(search)}`} onClick={close}>View all results</Link>}
    </div>
    <Link href={`/${workspace}/import`} onClick={close}><IconPlus />Import project</Link>
  </>;
}

type Props = { workspace: string; id: string; name: string; framework: string | null };

export function ProjectSwitcher({ workspace, id, name, framework }: Props) {
  const [open, setOpen] = useState(false);
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger className="project-switcher" aria-label={`Switch project, ${name}`}>
      <ProjectIcon framework={framework} /><span className="truncate">{name}</span><IconSelector size={16} />
    </PopoverTrigger>
    <PopoverContent className="project-choices" align="start">
      {open && <Choices workspace={workspace} id={id} close={() => setOpen(false)} />}
    </PopoverContent>
  </Popover>;
}
