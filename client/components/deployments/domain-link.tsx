"use client";

import { IconArrowUpRight, IconCheck, IconCopy, IconX } from "@tabler/icons-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function DomainLink({ url }: { url: string }) {
  const [status, setStatus] = useState<"Copy" | "Copied" | "Copy failed">("Copy");
  const host = new URL(url).host;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Copied");
    } catch {
      setStatus("Copy failed");
    }
    setTimeout(() => setStatus("Copy"), 1800);
  }
  return <div className="domain-link">
    <a href={url} target="_blank" rel="noreferrer" title={url}><span>{host}</span><IconArrowUpRight /></a>
    <Button variant="ghost" size="icon-xs" aria-label={`${status} ${host}`} title={status} onClick={copy}>
      {status === "Copied" ? <IconCheck /> : status === "Copy failed" ? <IconX /> : <IconCopy />}
    </Button>
    <span className="sr-only" role="status">{status !== "Copy" && status}</span>
  </div>;
}
