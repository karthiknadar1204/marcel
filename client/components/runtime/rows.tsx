import { Fragment } from "react";
import { IconAlertTriangle, IconArrowUpRight, IconBolt, IconChevronRight, IconScan } from "@tabler/icons-react";
import { changeFilters } from "@/hooks/use-runtime";
import { duration, time } from "@/lib/runtime";
import type { Invocation, RuntimeRow, Span } from "@/types/runtime";

export function Status({ row }: { row: Invocation }) {
  return <span className="rt-status" data-code={row.status ? Math.floor(row.status / 100) : undefined}>
    {row.status ?? "—"}{row.failure && <IconAlertTriangle aria-label={row.failure} />}
  </span>;
}

function timestamp(row: RuntimeRow) {
  const date = new Date(row.startedAt);
  return <time dateTime={row.startedAt} title={date.toLocaleString()}>
    <span>{date.toLocaleDateString("en-US", { month: "short", day: "numeric" })} </span>
    {time(row.startedAt)}<span>.{String(date.getMilliseconds()).padStart(3, "0")}</span>
  </time>;
}

function select(row: RuntimeRow, span?: Span) {
  changeFilters({ request: row.requestId, span: span?.id ?? "" });
}

function RequestRow({ row }: { row: RuntimeRow }) {
  const message = row.failure ? "Function " + row.failure : row.message;
  return <button className="runtime-row" onClick={() => select(row)}>
    {timestamp(row)}
    <span className="rt-method">{row.method || "—"} <Status row={row} /></span>
    <span className="rt-host" title={row.host ?? undefined}>{row.host ?? row.environment}</span>
    <span className="rt-path" title={row.path ?? undefined}><IconBolt />{row.path ?? "Function invocation"}</span>
    <span className="rt-message" data-error={Boolean(row.failure || (row.status && row.status >= 500))}>
      {row.count > 1 && <small>{row.count}</small>}{message}
    </span>
    <span className="rt-duration">{duration(row.duration)}</span>
  </button>;
}

function TraceRow({ row, span }: { row: RuntimeRow; span?: Span }) {
  return <button className="runtime-row trace-row" onClick={() => select(row, span)}>
    {timestamp(row)}
    <span className="rt-path" data-error={span?.error}>
      {span ? <IconArrowUpRight /> : <IconScan />}{span?.name || [row.method, row.path].join(" ")}
    </span>
    <span className="rt-host">{span?.kind || row.environment}</span>
    <span className="rt-count">{span ? span.id.slice(0, 8) : row.spans.length + 1}</span>
    <Status row={row} />
    <span className="rt-duration">{duration(span?.duration ?? row.duration)}<IconChevronRight /></span>
  </button>;
}

export function RuntimeRows({ rows, traces, spans }: { rows: RuntimeRow[]; traces: boolean; spans: boolean }) {
  return <div className="runtime-list">
    {traces ? <div className="runtime-row trace-row">
      <span>Time</span><span>Span</span><span className="rt-host">Service</span>
      <span className="rt-count">{spans ? "Span ID" : "Spans"}</span><span>Status</span><span className="rt-duration">Duration</span>
    </div> : <div className="runtime-row">
      <span>Time</span><span>Status</span><span className="rt-host">Host</span><span>Request</span>
      <span className="rt-message">Messages</span><span className="rt-duration">Duration</span>
    </div>}
    {rows.map(row => traces ? <Fragment key={row.requestId}>
      <TraceRow row={row} />
      {spans && row.spans.toSorted((a, b) => a.start - b.start).map(span =>
        <TraceRow key={span.id} span={span} row={row} />)}
    </Fragment> : <RequestRow row={row} key={row.requestId} />)}
  </div>;
}
