import { setTimeout as sleep } from 'node:timers/promises';
import type { Command } from 'commander';
import { api } from '../api/client.js';
import { reportParams, reports, result, target, verification, type Options } from '../api/analytics.js';
import { minutes } from '../api/runtime.js';
import { projectId } from '../config/project.js';
import { formatReport } from '../output/analytics.js';
import { CliError, fail, output, progress } from '../output/index.js';
import { setupCommand } from './analytics-setup.js';
import { timeoutSeconds } from './deployments.js';

type Verify = Options & { wait?: boolean; timeout?: number; since?: string };

async function verify(options: Verify) {
  if (options.timeout && !options.wait) throw new CliError('USAGE', '--timeout requires --wait.');
  const start = Date.now();
  const after = options.since ? start - minutes(options.since) * 60_000 : 0;
  const params = target(options.env);
  const path = '/projects/' + projectId(options.project) + '/analytics/verify?' + params;
  const deadline = start + (options.timeout ?? 120) * 1000;
  if (options.wait) progress('Waiting for a pageview. Visit the deployed site in a browser.');
  const timeout = new CliError('TIMEOUT', 'No matching pageview received before timeout.');
  const signal = AbortSignal.timeout(deadline - start);
  while (!signal.aborted) {
    const state = await api(path, verification, { signal }).catch(error => {
      throw signal.aborted ? timeout : error;
    });
    if (!state.site) throw new CliError('NO_SITE', 'Run marcel analytics setup for ' + options.env + ' first.');
    const verified = state.lastPageview !== null && state.lastPageview >= after;
    if (verified || !options.wait) {
      const last = state.lastPageview ? 'Last pageview ' + new Date(state.lastPageview).toISOString() : 'No pageviews recorded.';
      if (!verified) return fail(new CliError('NO_PAGEVIEW', state.site.domain + ' is waiting for traffic. ' + last), { ...state, verified });
      return output({ ...state, verified }, state.site.domain + '  Verified\n' + last);
    }
    await sleep(Math.min(2500, deadline - Date.now()));
  }
  throw timeout;
}

function append(value: string, previous: string[] | undefined) {
  return [...(previous ?? []), value];
}

function select(command: Command) {
  return command.option('--project <uuid>', 'Override the linked project')
    .option('--env <environment>', 'production or preview', 'production');
}

export function analyticsCommands(program: Command) {
  const analytics = program.command('analytics').description('Set up and query web analytics');
  setupCommand(analytics);
  select(analytics.command('verify').description('Check for a recorded pageview'))
    .option('--since <duration>', 'Require a recent pageview, such as 5m, 1h or 7d')
    .option('--wait', 'Wait for a matching pageview')
    .option('--timeout <seconds>', 'Maximum wait in seconds (default 120)', timeoutSeconds)
    .action(verify);
  for (const name of reports) {
    const command = select(analytics.command(name).description('Read ' + name + ' analytics'))
      .option('--filter <key=value>', name === 'bots' ? 'Filter by bot, page or group (answers, training, indexing, other)'
        : 'Filter sessions by country, source, page, device, goal, utm_campaign, etc. Repeat to combine', append);
    if (name !== 'realtime') command
      .option('--period <range>', 'today, yesterday, 24h, 48h, 7d (default), 30d, 90d, 12m or all')
      .option('--from <date>', 'First date, YYYY-MM-DD in the site timezone')
      .option('--to <date>', 'Last date, inclusive')
      .option('--compare <period>', 'Compare with previous');
    if (name !== 'overview' && name !== 'revenue') command.option('--limit <count>',
      name === 'funnels' ? 'Show up to 20 saved funnels (default 10)' : 'Return 1 to 100 rows (default 10)');
    if (name === 'funnels') command.option('--step <type:value>', 'Repeat in order, e.g. --step page:/ --step goal:signup', append);
    command.action(async (options: Options) => {
      const params = reportParams(name, options);
      const data = await api('/projects/' + projectId(options.project) + '/analytics/' + name + '?' + params, result);
      output(data, formatReport(data));
    });
  }
}
