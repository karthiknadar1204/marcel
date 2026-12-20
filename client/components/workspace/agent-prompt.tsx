"use client";

import { IconCheck, IconCopy, IconRobot } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

export function AgentPrompt({ workspace }: { workspace: string }) {
  const prompt = `Set up Marcel for me. Fetch https://deploymarcel.space/get-started.md?workspace=${encodeURIComponent(workspace)} and follow it.`;
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
    } catch {
      setManual(true);
    }
  }

  return <>
    <Button className="agent-prompt" variant="outline" size="lg" onClick={copy}
      title="Copy setup instructions for your coding agent" aria-live="polite">
      <IconRobot aria-hidden="true" />
      {copied ? "Prompt copied" : "Paste to Your Agent"}
      {copied ? <IconCheck aria-hidden="true" /> : <IconCopy aria-hidden="true" />}
    </Button>
    <Dialog open={manual} onOpenChange={setManual}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Paste to Your Agent</DialogTitle>
          <DialogDescription>Copy this prompt and paste it into your coding agent to set up Marcel.</DialogDescription>
        </DialogHeader>
        <Textarea aria-label="Setup prompt" value={prompt} readOnly onFocus={event => event.target.select()} />
      </DialogContent>
    </Dialog>
  </>;
}
