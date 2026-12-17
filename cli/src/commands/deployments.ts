import { pageOptions, pagination } from '../config/pagination.js';
import { randomUUID } from 'node:crypto';
import type { Command } from 'commander';
import { z } from 'zod';
import { api } from '../api/client.js';
import { deploymentPath, inspect, summary, type InspectOptions } from '../api/deployments.js';
import { cleanRevision, git, repositoryName } from '../config/git.js';
import { projectId, readLink } from '../config/project.js';
import { CliError, output, progress } from '../output/index.js';
import { confirmAction, project } from './projects.js';

type Options = InspectOptions & {
  project?: string; prod?: boolean; yes?: boolean; dryRun?: boolean; requestId?: string; repo?: string; cache: boolean;
};

export function timeoutSeconds(value: string) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > 7200) throw new CliError('INVALID_TIMEOUT', 'Choose 1 to 7200 seconds.');
  return n;
}

export function timeoutOption(command: Command) {
  return command.option('--timeout <seconds>', 'Maximum wait in seconds', timeoutSeconds, 1800);
}

function waitOptions(command: Command) {
  return timeoutOption(command).option('--project <uuid>', 'Override the linked project');
}

function deployOptions(command: Command) {
  return waitOptions(command).option('--prod', 'Request a production deployment')
    .option('--request-id <uuid>', 'Idempotency key to reuse on retry')
    .option('--no-wait', 'Return after queueing').option('-y, --yes', 'Confirm production deployment');
}

async function submit(opts: Options, previous?: string) {
  const link = opts.project === undefined ? readLink() : null;
  const id = link?.projectId ?? projectId(opts.project);
  const requestId = opts.requestId ?? randomUUID();
  if (!z.uuid().safeParse(requestId).success) throw new CliError('INVALID_REQUEST_ID', 'Use a UUID for --request-id.');
  const environment = opts.prod ? 'production' : 'preview';
  const source = previous ? null : { revision: cleanRevision(), repository: opts.repo ?? repositoryName(git('remote', 'get-url', 'origin')) };
  const target = await api('/projects/' + id, project);
  if (link && (target.root !== link.root || target.repository !== link.repository)) {
    throw new CliError('PROJECT_CHANGED', 'The project source changed. Review the root and run marcel link again.');
  }
  if (source && target.repository.toLowerCase() !== source.repository.toLowerCase()) {
    throw new CliError('PROJECT_MISMATCH', 'Origin differs from the linked repository. Run marcel link.');
  }
  if (opts.prod && !opts.dryRun) await confirmAction('Deploy ' + target.name + ' (' + id + ') to production?', opts.yes);
  progress([target.name, environment, source?.revision.branch, source?.revision.sha.slice(0, 7)].filter(Boolean).join('  ·  '));
  const path = '/projects/' + id + '/deployments';
  const params = { requestId, environment };
  if (opts.dryRun && previous) {
    const plan = await api(deploymentPath(id, previous) + '/redeploy', z.object({
      dryRun: z.literal(true), projectId: z.uuid(), deploymentId: z.uuid(), commitSha: z.string(),
      branch: z.string(), environment: z.string(), restoreCache: z.boolean(), existingId: z.uuid().nullable(),
    }), { body: { ...params, restoreCache: opts.cache, dryRun: true } });
    return output(plan, [plan.environment, plan.branch, plan.commitSha, 'Dry run. No deployment queued.'].join('\n'));
  }
  if (opts.dryRun) {
    const plan = await api(path, z.object({ dryRun: z.literal(true), name: z.string(), projectId: z.uuid(),
      repository: z.string(), branch: z.string(), root: z.string(), commitSha: z.string(),
      framework: z.string(), packageManager: z.string().nullable(), environment: z.string() }),
    { body: { ...params, ...source, root: target.root, dryRun: true } });
    return output(plan, [plan.repository, plan.root, plan.commitSha, plan.framework, plan.packageManager, 'Dry run. No deployment queued.'].join('\n'));
  }
  const result = previous
    ? await api(deploymentPath(id, previous) + '/redeploy', z.object({ id: z.uuid() }), { body: { ...params, restoreCache: opts.cache } })
    : await api(path, z.object({ id: z.uuid(), created: z.boolean() }), { body: { ...params, ...source, root: target.root, dryRun: false } });
  if ('created' in result && !result.created) progress('Using an existing deployment for this revision.');
  await inspect(id, result.id, opts);
}

export function deploymentCommands(program: Command) {
  deployOptions(program.command('deploy').description('Deploy the current pushed Git commit to a preview'))
    .option('--dry-run', 'Verify the exact GitHub revision without queueing a build')
    .option('--repo <owner/repo>', 'Override GitHub origin detection')
    .action(async options => submit(options));
  deployOptions(program.command('redeploy <id>').description('Rebuild a finished deployment as a preview by default'))
    .option('--dry-run', 'Check the source and target without queueing a rebuild')
    .option('--no-cache', 'Skip restoring the build cache').action(async (id, options) => submit(options, id));
  waitOptions(program.command('inspect <id>').description('Read deployment status and URLs'))
    .option('--wait', 'Follow events until the build finishes').option('--logs', 'Include recorded build logs')
    .action(async (id, options) => { await inspect(projectId(options.project), id, options); });
  pageOptions(program.command('deployments').description('List deployments for the project')).option('--project <uuid>')
    .option('--status <status>').option('--env <environment>')
    .action(async options => {
      const params = pagination(options);
      if (options.status) params.set('status', options.status);
      if (options.env) params.set('environment', options.env);
      const data = await api('/projects/' + projectId(options.project) + '/deployments?' + params,
        z.object({ deployments: z.array(summary), hasMore: z.boolean() }));
      output(data, data.deployments.map(row => [row.id, row.environment, row.status, row.branch, row.commitSha.slice(0, 7),
        row.createdAt].join('  ')).join('\n') || 'No deployments yet.');
    });
  program.command('cancel <id>').description('Cancel an unfinished deployment').option('--project <uuid>')
    .option('--dry-run', 'Check cancellation permissions and build state')
    .option('-y, --yes', 'Confirm cancellation').action(async (id, options) => {
      const path = deploymentPath(projectId(options.project), id);
      if (options.dryRun) {
        const plan = await api(path + '/cancel/plan', summary.pick({ id: true, environment: true, status: true })
          .extend({ dryRun: z.literal(true), projectId: z.uuid() }), { body: {} });
        return output(plan, [id, plan.environment, plan.status, 'Dry run. No change.'].join('  '));
      }
      const item = await api(path, summary);
      await confirmAction('Cancel ' + item.environment + ' deployment ' + id + '?', options.yes);
      const result = await api(path + '/cancel', z.object({ id: z.uuid(), status: z.literal('canceled') }), { body: {} });
      output(result, 'Canceled ' + id);
    });
}
