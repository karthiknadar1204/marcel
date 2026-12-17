import type { summarize, values } from '../api/metrics.js';
import { number } from './runtime.js';

function display(metrics: ReturnType<typeof values>) {
  return Object.entries(metrics).map(([name, value]) => {
    if (value === null) return name + ' —';
    if (typeof value === 'number') {
      const unit = name === 'coverage' || name === 'error-rate' ? '%' : name === 'compute' ? ' ms' : '';
      return name + ' ' + number(value) + unit;
    }
    if ('p95Ms' in value) {
      return 'latency  p50 ' + number(value.p50Ms) + ' ms  p95 ' + number(value.p95Ms) + ' ms  (' + value.timed + ' timed)';
    }
    return 'memory  ' + number(value.peakMB) + ' / ' + number(value.allocatedMB) + ' MB';
  });
}

export function formatMetrics(title: string, data: ReturnType<typeof summarize>) {
  return [
    title,
    ...display(data.metrics).map(value => '  ' + value),
    ...(data.routes?.length ? ['Busiest routes (up to 20)'] : []),
    ...data.routes?.map(route => [route.method ?? '—', route.path ?? '—', ...display(route.metrics)].join('  ')) ?? [],
    ...data.series?.map(point => [point.timestamp, ...display(point.metrics)].join('  ')) ?? [],
  ].join('\n');
}
