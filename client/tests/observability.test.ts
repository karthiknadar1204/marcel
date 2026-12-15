import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MetricsGrid } from "../components/runtime/metrics";
import { buckets } from "../lib/runtime";
import type { Metrics, Stats } from "../types/runtime";

const totals: Metrics = {
  total: 8, timed: 5, invocations: 7, failed: 2, timeout: 1, cold: 1,
  p50: 125, p95: 450, clientErrors: 0, compute: 30500, memory: 125, capacity: 1024,
};
const stats: Stats = { start: 0, interval: 3600000, totals, series: [{ bucket: 0, ...totals }] };

function render(props: Pick<Parameters<typeof MetricsGrid>[0], "cdn" | "stats">) {
  return renderToStaticMarkup(createElement(MetricsGrid, { root: "/example", filters: "range=60", ...props }));
}

test("CDN requests, runtime records and completed reports have independent counts", () => {
  const data = { state: "ready" as const, start: 0, end: 3600000, total: 12, reported: true, series: [{ timestamp: 0, total: 12 }] };
  const html = render({ stats, cdn: { data, failed: false } });
  const values = Array.from(html.matchAll(/<section [^>]*aria-label="([^"]+)".*?<strong>([^<]+)/g), m => [m[1], m[2]]);
  assert.deepEqual(values.slice(0, 3), [["CDN requests", "12"], ["Function invocations", "7"], ["Runtime requests", "8"]]);
  assert.match(html, /62.5%/);
  assert.match(html, /5 of 8 timed · 3 missing/);
  assert.equal(html.match(/How Marcel calculates /g)?.length, 8);
});

test("timing coverage and errors use runtime requests, leaving idle intervals blank", () => {
  const [first, idle] = buckets(stats);
  assert.equal(first.coverage, 62.5);
  assert.equal(first.rate, 25);
  assert.equal(idle.rate, null);
  assert.equal(idle.coverage, null);
  assert.equal(idle.p95, null);
});

test("missing timings and unavailable CDN data never display invented zeroes", () => {
  const untimed = { ...stats, totals: { ...totals, timed: 0, p50: null, p95: null }, series: [] };
  const html = render({ stats: untimed, cdn: { failed: true } });
  assert.match(html, /CloudFront metrics unavailable/);
  assert.match(html, /No recorded request durations/);
  assert.match(html, /0 of 8 timed · 8 missing/);
  assert.doesNotMatch(html, /NaN|Infinity/);
  assert.match(render({ stats, cdn: null }), /Preview URLs go directly to Lambda/);
});

test("an idle runtime and a CDN with no samples leave rates and timings unavailable", () => {
  const idle: Metrics = {
    total: 0, timed: 0, invocations: 0, failed: 0, timeout: 0, cold: 0,
    p50: null, p95: null, clientErrors: 0, compute: 0, memory: null, capacity: null,
  };
  const data = { state: "ready" as const, start: 0, end: stats.interval, total: 0, reported: false, series: [] };
  const html = render({ stats: { ...stats, totals: idle, series: [] }, cdn: { data, failed: false } });
  assert.match(html, /No requests reported by CloudFront yet/);
  assert.match(html, /No requests in this time range/);
  assert.doesNotMatch(html, /NaN|Infinity|0%|0 ms/);
});
