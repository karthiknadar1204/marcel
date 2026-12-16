import { IconCheck, IconCopy } from '@tabler/icons-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

export function CopyButton({ text, label = 'Copy', primary = false }: { text: string; label?: string; primary?: boolean }) {
  const [status, setStatus] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Copied');
    } catch {
      setStatus('Copy failed');
    }
    setTimeout(() => setStatus(''), 1800);
  }
  return <Button type="button" size={primary ? 'default' : 'sm'} variant={primary ? 'default' : 'ghost'} onClick={copy}>
    {status === 'Copied' ? <IconCheck /> : <IconCopy />}
    <span aria-live="polite">{status || label}</span>
  </Button>;
}

export function Code({ label, children }: { label?: string; children: string }) {
  return <div className="min-w-0 overflow-hidden rounded-lg border bg-black">
    <div className="flex items-center justify-between border-b bg-white/5 py-1 pr-1 pl-3">
      <span className="font-mono text-xs text-muted-foreground">{label}</span>
      <CopyButton text={children} />
    </div>
    <pre tabIndex={0} className="overflow-auto p-4 font-mono text-[13px] leading-relaxed max-sm:whitespace-pre-wrap max-sm:wrap-anywhere text-neutral-200"><code>{children}</code></pre>
  </div>;
}

export function CopyField({ value }: { value: string }) {
  return <div className="flex min-w-0 items-center gap-2 rounded-lg border bg-black py-1 pr-1 pl-3">
    <code className="min-w-0 flex-1 truncate font-mono text-[13px]">{value}</code>
    <CopyButton text={value} />
  </div>;
}
