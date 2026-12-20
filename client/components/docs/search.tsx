"use client";

import { IconArrowUpRight, IconBook, IconSearch, IconTerminal2 } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

type Result = { href: string; title: string; keywords: string[] };

export function Search({ guides, commands }: { guides: Result[]; commands: Result[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  function select(href: string) {
    setOpen(false);
    router.push(href);
  }

  return <>
    <button className="docs-search" onClick={() => setOpen(true)} aria-label="Search docs" aria-keyshortcuts="Meta+k Control+k">
      <IconSearch size={17} /><span>Search docs</span><kbd>⌘ K</kbd>
    </button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="docs-dialog" showCloseButton={false}>
        <DialogTitle className="sr-only">Search documentation</DialogTitle>
        <Command label="Documentation">
          <CommandInput placeholder="Search guides and commands…" />
          <CommandList>
            <CommandEmpty>No matches. Try deploy or domains.</CommandEmpty>
            {[{ heading: "Guides", items: guides, Icon: IconBook }, { heading: "Commands", items: commands, Icon: IconTerminal2 }].map(({ heading, items, Icon }) =>
              <CommandGroup key={heading} heading={heading}>
                {items.map(item => <CommandItem key={item.href} value={item.title} keywords={item.keywords}
                  onSelect={() => select(item.href)}>
                  <Icon /> {item.title}<IconArrowUpRight className="ml-auto" />
                </CommandItem>)}
              </CommandGroup>)}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  </>;
}
