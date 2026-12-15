"use client";

import { IconBrandGithub, IconCube, IconDots, IconSettings, IconWorld } from "@tabler/icons-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export function ProjectMenu({ path, name, repository }: { path: string; name: string; repository: string }) {
  return <DropdownMenu>
    <DropdownMenuTrigger aria-label={`Actions for ${name}`} render={<Button variant="ghost" size="icon-sm" />}>
      <IconDots />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-48">
      <DropdownMenuItem render={<Link href={path + "/deployments"} />}><IconCube />Deployments</DropdownMenuItem>
      <DropdownMenuItem render={<Link href={path + "/domains"} />}><IconWorld />Domains</DropdownMenuItem>
      <DropdownMenuItem render={<Link href={path + "/settings"} />}><IconSettings />Settings</DropdownMenuItem>
      <DropdownMenuItem render={<a href={`https://github.com/${repository}`} target="_blank" rel="noreferrer" />}>
        <IconBrandGithub />GitHub repository
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}
