"use client";

import { IconMenu2 } from "@tabler/icons-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

type Group = { name: string; links: { title: string; href: string }[] };

export function Navigation({ groups }: { groups: Group[] }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const nav = <nav aria-label="CLI documentation" className="docs-nav">
    {groups.map(({ name, links }) => <div key={name}>
      <h2>{name}</h2>
      {links.map(({ title, href }) => <Link key={href} href={href} onClick={() => setOpen(false)}
        aria-current={path === href ? "page" : href !== "/docs" && path.startsWith(href + "/") ? "location" : undefined}>
        {title}
      </Link>)}
    </div>)}
  </nav>;

  return <>
    <aside className="docs-sidebar">{nav}</aside>
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="docs-menu" aria-label="Open documentation menu"><IconMenu2 size={18} /> Menu</SheetTrigger>
      <SheetContent side="left" className="docs-drawer">
        <SheetTitle>Marcel CLI</SheetTitle>
        {nav}
      </SheetContent>
    </Sheet>
  </>;
}
