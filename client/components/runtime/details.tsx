import { IconArrowUpRight, IconCheck, IconCopy } from "@tabler/icons-react";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { changeFilters } from "@/hooks/use-runtime";
import { duration, readRuntime, time } from "@/lib/runtime";
import type { RuntimeDetail } from "@/types/runtime";
import { Status } from "./rows";
import { Waterfall } from "./waterfall";

function Identifier({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { setError(true); }
  }
  return <div><span>{label}</span><code>{value}</code>
    <Button variant="ghost" size="icon-xs" aria-label={copied ? "Copied" : "Copy " + label} onClick={copy}>
      {copied ? <IconCheck /> : <IconCopy />}
    </Button>{error && <span role="alert">Copy failed</span>}</div>;
}

function Messages({ request, root }: { request: RuntimeDetail; root: string }) {
  return <section className="rt-logs">
    <h3>Messages <small>{request.logs.length}</small></h3>
    {request.failure && <p className="rt-error">Lambda reported a function {request.failure}.</p>}
    {!request.logs.length && !request.failure && <p>No console output for this request.</p>}
    {request.logs.map((log, index) => <article key={index} data-level={log.level}>
      <header><strong>{log.level}</strong> +{duration(log.offset)}
        {log.span && <Link href={`${root}/traces?request=${request.requestId}&span=${log.span}`}>View span</Link>}
      </header>
      <pre>{log.message}</pre>
    </article>)}
  </section>;
}

function Details({ data, root, trace, selected }: {
  data: RuntimeDetail; root: string; trace: boolean; selected: string | null;
}) {
  const { requestId, deploymentId, traceId } = data;
  return <>
    <header className="rt-request-title"><code>{data.method} {data.path ?? "Function invocation"}</code><Status row={data} /></header>
    <p className="rt-started">Request started <time>{new Date(data.startedAt).toLocaleDateString()} {time(data.startedAt)}</time></p>
    <div className="rt-facts">
      <Identifier label="Request ID" value={requestId} />
      {traceId && <Identifier label="Trace ID" value={traceId} />}
      {data.host && <div><span>Host</span><code>{data.host}</code></div>}
      <div><span>Environment</span>{data.environment}</div>
      <div><span>Deployment</span>
        <Link href={`${root}/deployments/${deploymentId}`}>{data.commit.slice(0, 7)} · {data.branch} <IconArrowUpRight /></Link>
      </div>
    </div>
    {(trace || traceId) && <Link className="rt-crosslink" href={`${root}/${trace ? "logs" : "traces"}?request=${requestId}`}>
      {trace ? "View request logs" : "View trace"}<IconArrowUpRight /></Link>}
    {trace && traceId && <Waterfall key={selected} request={data} selected={selected} />}
    {!trace && <Messages request={data} root={root} />}
    <h3>Function invocation</h3>
    <div className="rt-facts">
      <div><span>Request duration</span>{duration(data.duration)}</div>
      <div><span>Execution duration</span>{duration(data.invocation)}</div>
      {data.init !== null && <div><span>Cold start</span>{duration(data.init)}</div>}
      <div><span>Peak memory</span>{data.memory ? data.memory + " / " + data.capacity + " MB" : "—"}</div>
      <div><span>Region</span>ap-southeast-2</div>
    </div>
    {trace && <Messages request={data} root={root} />}
    {!traceId && <p className="mt-3 text-neutral-400">This release predates tracing. Redeploy to capture request paths, console output and spans.</p>}
    {data.truncated && <p>Some messages or spans exceeded the capture limit.</p>}
  </>;
}

type Props = { endpoint: string; root: string; id: string; span: string | null; trace: boolean };
export function RuntimeDetails({ endpoint, root, id, span, trace }: Props) {
  const { data, error, mutate } = useSWR<RuntimeDetail>(endpoint + "/" + encodeURIComponent(id), readRuntime, {
    shouldRetryOnError: false, revalidateOnFocus: false,
  });
  return <Sheet open onOpenChange={open => { if (!open) changeFilters({ request: "", span: "" }); }}>
    <SheetContent className="runtime-detail" data-trace={trace}>
      <SheetTitle>{trace ? "Trace details" : "Request details"}</SheetTitle>
      {error ? <p role="alert">{error.message} <Button variant="outline" onClick={() => mutate()}>Retry</Button></p> :
        data ? <Details data={data} root={root} selected={span} trace={trace} /> : <Skeleton className="h-56" />}
    </SheetContent>
  </Sheet>;
}
