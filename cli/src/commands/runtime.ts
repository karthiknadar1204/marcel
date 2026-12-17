import type { Command } from 'commander';
import { z } from 'zod';
import { api } from '../api/client.js';
import { inspect, summary } from '../api/deployments.js';
import { followLogs } from '../api/live-logs.js';
import { detail, minutes, records, runtimeParams, type Filters } from '../api/runtime.js';
import { projectId } from '../config/project.js';
import { CliError, json, output } from '../output/index.js';
import { formatTrace, printRecords } from '../output/runtime.js';
import { timeoutSeconds } from './deployments.js';

type Options = Filters & {
  follow?: boolean; timeout?: number;
  project?: string; since?: string; limit?: string; cursor?: string; slow?: boolean; build?: boolean;
};

export function runtimeFilters(command: Command) {
  return command.option('--project <uuid>', 'Override the linked project')
    .option('--deployment <uuid>', 'Filter by deployment ID')
    .option('--env <environment>', 'production or preview')
    .option('--path <path>', 'Exact request path')
    .option('--method <method>', 'HTTP method, such as GET')
    .option('--status <status>', 'HTTP code, class (5xx), failed or timeout')
    .option('--min-duration <ms>', 'Minimum request duration in milliseconds')
    .option('--trace <id>', 'Exact 32-character trace ID')
    .option('--search <query>', 'Search request metadata, logs and spans')
    .option('--level <level>', 'Application log level: error, warn, info, log or debug');
}

function readOptions(command: Command) {
  return runtimeFilters(command)
    .option('--since <duration>', 'Look back 1m to 7d, such as 30m or 1h (default 1h)')
    .option('--limit <count>', 'Return 1 to 100 requests (default 50)')
    .option('--cursor <cursor>', 'Continue from the previous page');
}

async function buildLogs(project: string, options: Options) {
  const { build, project: override, deployment, follow, timeout, ...filters } = options;
  if (Object.values(filters).some(value => value !== undefined)) {
    throw new CliError('USAGE', 'Request filters apply to runtime logs. Use --deployment to select a build.');
  }
  const id = deployment ?? (await api('/projects/' + project + '/deployments',
    z.object({ deployments: z.array(summary) }))).deployments[0]?.id;
  if (!id) throw new CliError('NO_DEPLOYMENT', 'No deployment exists for this project.');
  await inspect(project, id, { logs: true, wait: !!follow, timeout: timeout ?? 1800 });
}

async function read(traces: boolean, options: Options) {
  const project = projectId(options.project);
  if (options.follow && json) throw new CliError('USAGE', 'Use --jsonl with --follow.');
  if (options.follow && options.cursor) throw new CliError('USAGE', 'Choose --follow or --cursor.');
  if (!options.follow && options.timeout) throw new CliError('USAGE', '--timeout requires --follow.');
  if (options.build) return buildLogs(project, options);
  if (options.slow && options.minDuration !== undefined) throw new CliError('USAGE', 'Choose --slow or --min-duration.');
  const params = runtimeParams({ ...options, minDuration: options.slow ? '1000' : options.minDuration }, minutes(options.since ?? '1h'));
  if (options.limit !== undefined) {
    if (!/^([1-9]\d?|100)$/.test(options.limit)) throw new CliError('INVALID_LIMIT', 'Choose a limit from 1 to 100.');
    params.set('limit', options.limit);
  }
  if (options.cursor !== undefined) params.set('cursor', options.cursor);
  const path = '/projects/' + project + '/runtime';
  if (options.follow) return followLogs(path, params, options.timeout);
  printRecords(await api(path + (traces ? '/traces?' : '/logs?') + params, records), traces);
}

export function runtimeCommands(program: Command) {
  readOptions(program.command('logs').description('Show runtime requests and application logs from the last hour'))
    .option('-f, --follow', 'Stream new requests or follow the selected build')
    .option('--timeout <seconds>', 'Stop following after 1 to 7200 seconds', timeoutSeconds)
    .option('--build', 'Read build output for the latest or selected deployment')
    .action(async options => read(false, options));

  const traces = readOptions(program.command('traces').description('List traced requests from the last hour'))
    .option('--slow', 'Only requests lasting at least one second')
    .action(async options => read(true, options));
  traces.command('inspect <request-id>').description('Show request timing, spans, logs and linked requests')
    .action(async (id, _options, command: Command) => {
      if (!z.guid().safeParse(id).success) throw new CliError('INVALID_ID', 'Use a request ID from marcel logs or marcel traces.');
      const project = projectId(command.optsWithGlobals().project);
      const item = await api('/projects/' + project + '/runtime/' + id, detail);
      output(item, formatTrace(item));
    });
}
