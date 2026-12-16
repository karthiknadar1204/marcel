"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { IconArrowUpRight, IconChevronDown, IconDots, IconHistory, IconPlus, IconSettings, IconTerminal2 } from "@tabler/icons-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export function Visit({ url, urls }: { url: string; urls: string[] }) {
  const link = <a href={url} target="_blank" rel="noreferrer" data-slot="button" className={buttonVariants()}>Visit</a>;
  if (urls.length < 2) return link;
  return <ButtonGroup aria-label="Visit deployment">
    {link}
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="icon" aria-label="Visit another domain" className="shadow-[-1px_0_#0003]" />}>
        <IconChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-fit max-w-[min(24rem,90vw)]">
        {urls.map(address => <DropdownMenuItem key={address} render={<a href={address} target="_blank" rel="noreferrer" />}>
          <span className="truncate">{new URL(address).host}</span><IconArrowUpRight />
        </DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  </ButtonGroup>;
}

export function OverviewMenu({ path, branch, sha, children }: {
  path: string; branch?: string; sha?: string; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return <>
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Deployment actions" />}>
        <IconDots />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {children && <DropdownMenuItem onClick={() => setOpen(true)}><IconPlus />Create deployment</DropdownMenuItem>}
        <DropdownMenuItem render={<Link href={path + "/deployments?view=releases"} />}><IconHistory />Production history</DropdownMenuItem>
        <DropdownMenuItem render={<Link href={path + "/build-logs"} />}><IconTerminal2 />Build logs</DropdownMenuItem>
        <DropdownMenuItem render={<Link href={path + "/settings?edit=1"} />}><IconSettings />Edit setup</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Create deployment</DialogTitle>
          <DialogDescription className="wrap-anywhere">Build <code>{sha?.slice(0, 7)}</code> from {branch} with the saved project settings.</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  </>;
}
