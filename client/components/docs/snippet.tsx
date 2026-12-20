"use client";

import { IconCheck, IconCopy } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";

export function Snippet({ children, prompt = false }: { children: string; prompt?: boolean }) {
  const [status, setStatus] = useState("");
  const code = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(""), 2200);
    return () => clearTimeout(timer);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(children);
      setStatus("Copied");
    } catch {
      if (code.current) window.getSelection()?.selectAllChildren(code.current);
      setStatus("Select and copy manually");
    }
  }

  return <div className="docs-snippet">
    <pre className={prompt ? "docs-prompt" : undefined}><code ref={code}>{prompt ? children :
      children.split("\n").map((line, i) => <span className="docs-line" key={i}>
        {i > 0 && "\n"}{line.split(/( --[a-z-]+|^\S+)/g).map((part, j) =>
          j % 2 ? <span key={j}>{part}</span> : part)}
      </span>)}</code></pre>
    <button type="button" aria-label={prompt ? "Copy prompt" : "Copy command"} onClick={copy}>
      {status === "Copied" ? <IconCheck /> : <IconCopy />}
    </button>
    <span className="docs-copy-status" role="status">{status}</span>
  </div>;
}
