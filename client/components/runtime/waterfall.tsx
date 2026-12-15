import { useState } from "react";
import type { RuntimeDetail, Span } from "@/types/runtime";
import { duration } from "@/lib/runtime";

function timeline(request: RuntimeDetail) {
  const nodes: Span[] = [];
  const origin = Math.min(...[request, ...request.linked].map(item => Date.parse(item.startedAt)));
  for (const item of [request, ...request.linked]) {
    const offset = Date.parse(item.startedAt) - origin;
    if (!item.root) continue;
    nodes.push({
      id: item.root, parent: item.parent || undefined, name: [item.method, item.path].join(" "), kind: "runtime",
      start: offset, duration: item.duration ?? 0, error: Boolean(item.failure || (item.status && item.status >= 500)),
    });
    for (const span of item.spans) nodes.push({ ...span, start: offset + span.start });
  }
  const sorted = nodes.sort((a, b) => a.start - b.start || b.duration - a.duration);
  const depth = new Map<string, number>();
  for (const node of sorted) {
    const parent = node.parent && depth.get(node.parent);
    depth.set(node.id, typeof parent === "number" ? parent + 1 : 0);
  }
  return { sorted, depth, total: Math.max(1, ...sorted.map(span => span.start + span.duration)) };
}

export function Waterfall({ request, selected }: { request: RuntimeDetail; selected: string | null }) {
  const { sorted, depth, total } = timeline(request);
  const [active, setActive] = useState(selected);
  const current = sorted.find(span => span.id === active);
  return <section className="waterfall">
    <h3>Trace waterfall <small>{sorted.length} spans</small></h3>
    <div className="waterfall-scale"><span>0 ms</span><span>{duration(total / 2)}</span><span>{duration(total)}</span></div>
    {sorted.map(span => <button key={span.id} data-kind={span.kind} data-error={span.error} title={span.name}
      aria-pressed={active === span.id} onClick={() => setActive(active === span.id ? null : span.id)}>
      <span style={{ paddingLeft: Math.min(depth.get(span.id) ?? 0, 5) * 8 }}>{span.name}</span>
      <span><i style={{ left: Math.min(99, span.start / total * 100) + "%", width: span.duration / total * 100 + "%" }} /></span>
      <code>{duration(span.duration)}</code>
    </button>)}
    {current && <div className="rt-facts">
      <div><span>Operation</span><code>{current.name}</code></div>
      <div><span>Span ID</span><code>{current.id}</code></div>
      {current.parent && <div><span>Parent</span><code>{current.parent}</code></div>}
      <div><span>Service</span>{current.kind}</div>
      <div><span>Start offset</span>{duration(current.start)}</div>
      <div><span>Duration</span>{duration(current.duration)}</div>
    </div>}
  </section>;
}
