import type { Command } from 'commander';
import { z } from 'zod';
import { api } from '../api/client.js';
import { cdn, names, stats, summarize, type Metric } from '../api/metrics.js';
import { minutes, runtimeParams, type Filters } from '../api/runtime.js';
import { projectId } from '../config/project.js';
import { CliError, output } from '../output/index.js';
import { formatMetrics } from '../output/metrics.js';
import { runtimeFilters } from './runtime.js';

type Options = Filters & {
  project?: string; period: string; metric?: Metric; series?: boolean; routes?: boolean; compare?: string;
};

async function cdnRequests(project: string, params: URLSearchParams, options: Options) {
  if (options.compare || options.routes || params.size !== 1) {
    throw new CliError('USAGE', 'CDN counts are distribution-wide. Use --period and --series without request filters.');
  }
  if (!['30', '60', '360', '720', '1440', '10080'].includes(params.get('range')!)) {
    throw new CliError('INVALID_RANGE', 'Choose 30m, 1h, 6h, 12h, 24h or 7d for CDN requests.');
  }
  const result = await api('/projects/' + project + '/runtime/cdn?' + params, cdn);
  const source = 'Generated production distribution';
  if (result.state === 'unconfigured') {
    return output({ projectId: project, source, state: result.state }, 'No generated production distribution.');
  }
  const start = new Date(result.start).toISOString();
  const end = new Date(result.end).toISOString();
  const total = result.reported ? result.total : null;
  const series = options.series && result.reported ? result.series.map(row => ({
    timestamp: new Date(row.timestamp).toISOString(), total: row.total,
  })) : undefined;
  output({ projectId: project, source, start, end, reported: result.reported, metrics: { 'cdn-requests': total }, series },
    [source + ' (excludes custom domains)', start + ' to ' + end, 'cdn-requests  ' + (total ?? 'No data reported'),
      ...series?.map(row => row.timestamp + '  ' + row.total) ?? []].join('\n'));
}

async function metrics(options: Options) {
  const project = projectId(options.project);
  const params = runtimeParams(options, minutes(options.period));
  if (options.metric !== undefined && !names.includes(options.metric)) {
    throw new CliError('INVALID_METRIC', 'Choose ' + names.join(', ') + '.');
  }
  if (options.metric === 'cdn-requests') return cdnRequests(project, params, options);
  if (options.compare !== undefined) {
    if (!options.deployment || !z.uuid().safeParse(options.compare).success || options.compare === options.deployment) {
      throw new CliError('USAGE', 'Use --deployment and --compare with different deployment IDs.');
    }
    params.set('compare', options.compare);
  }
  if (options.routes) params.set('routes', '1');
  const data = await api('/projects/' + project + '/runtime/metrics?' + params, stats);
  const start = new Date(data.start).toISOString();
  const end = new Date(data.start + data.interval).toISOString();
  const current = summarize(data, options.metric, !!options.series);
  const comparison = data.comparison && { deploymentId: options.compare, ...summarize(data.comparison, options.metric, !!options.series) };
  output({ projectId: project, start, end, deploymentId: options.deployment, ...current, comparison },
    [start + ' to ' + end, formatMetrics('Runtime  ' + (options.deployment ?? project), current),
      comparison && formatMetrics('Comparison  ' + options.compare, comparison)].filter(Boolean).join('\n'));
}

export function metricCommands(program: Command) {
  runtimeFilters(program.command('metrics').description('Show runtime totals, latency and resource usage'))
    .option('--period <duration>', 'Look back 1m to 7d', '24h')
    .option('--metric <name>', names.join(', '))
    .option('--routes', 'Break down runtime metrics by the 20 busiest method and path pairs')
    .option('--series', 'Include time buckets in chronological order')
    .option('--compare <uuid>', 'Compare --deployment with a second deployment over the same period')
    .action(metrics);
}
