import { CloudWatchClient, GetMetricStatisticsCommand } from '@aws-sdk/client-cloudwatch';
import type { RuntimeQuery } from '../../validators/runtime';
import { awsConfig } from './build-stack';
import { distribution } from './cdn';

const metrics = new CloudWatchClient({ ...awsConfig, region: 'us-east-1', maxAttempts: 2 });
const minute = 60_000;
type Range = RuntimeQuery['range'];

async function readRequests(projectId: string, host: string, range: Range, end: number) {
  const signal = AbortSignal.timeout(8000);
  const site = await distribution(projectId, signal);
  if (!site?.Id || site.DomainName !== host) throw new Error('Unable to match the project distribution.');

  const start = end - Number(range) * minute;
  const period = Math.max(minute, (end - start) / 60);
  const { Datapoints } = await metrics.send(new GetMetricStatisticsCommand({
    Namespace: 'AWS/CloudFront', MetricName: 'Requests', Statistics: ['Sum'],
    Dimensions: [{ Name: 'DistributionId', Value: site.Id }, { Name: 'Region', Value: 'Global' }],
    StartTime: new Date(start), EndTime: new Date(end), Period: period / 1000,
  }), { abortSignal: signal });

  const series = Array.from({ length: (end - start) / period }, (_, i) => ({ timestamp: start + i * period, total: 0 }));
  for (const point of Datapoints ?? []) {
    if (!point.Timestamp || point.Sum == null) continue;
    const bucket = Math.floor((point.Timestamp.getTime() - start) / period);
    if (series[bucket]) series[bucket].total += point.Sum;
  }
  const total = series.reduce((sum, point) => sum + point.total, 0);
  return { state: 'ready' as const, start, end, series, total, reported: !!Datapoints?.length };
}

const cache = new Map<string, ReturnType<typeof readRequests>>();
let windowEnd = 0;

export function cloudFrontRequests(projectId: string, host: string, range: Range) {
  const end = Math.floor(Date.now() / minute) * minute;
  if (end !== windowEnd) {
    windowEnd = end;
    cache.clear();
  }
  const key = [projectId, host, range].join('/');
  const cached = cache.get(key);
  if (cached) return cached;
  const pending = readRequests(projectId, host, range, end).catch(error => {
    if (cache.get(key) === pending) cache.delete(key);
    throw error;
  });
  cache.set(key, pending);
  return pending;
}
