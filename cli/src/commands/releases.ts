import { randomUUID } from 'node:crypto';
import type { Command } from 'commander';
import { z } from 'zod';
import { api } from '../api/client.js';
import { inspect, type InspectOptions } from '../api/deployments.js';
import { projectId } from '../config/project.js';
import { CliError, output, progress } from '../output/index.js';
import { timeoutOption } from './deployments.js';
import { confirmAction } from './projects.js';

const deployment = z.object({ id: z.uuid(), commitSha: z.string() });
const state = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  production: z.object({
    revision: z.number(), url: z.string(), generatedUrl: z.string(), pendingId: z.uuid().nullable(),
    autoAssign: z.boolean(), current: deployment.extend({ branch: z.string(), previewUrl: z.string().nullable() }).nullable(),
  }),
  rollback: deployment.nullable(), hasMore: z.boolean(),
  releases: z.array(z.object({
    revision: z.number(), action: z.string(), deploymentId: z.uuid(), previousId: z.uuid().nullable(),
    createdAt: z.string(), commitSha: z.string(), actor: z.string(), reason: z.string().nullable(), autoAssign: z.boolean(),
  })),
});
const plan = z.object({ id: z.uuid(), rebuild: z.boolean(), name: z.string(), commitSha: z.string().optional() });
const result = z.object({ id: z.uuid(), queued: z.boolean() });
type Options = InspectOptions & { project?: string; yes?: boolean; dryRun?: boolean; requestId?: string; revision?: string };
type Action = 'promote' | 'rollback' | 'resume';

function describe(data: z.infer<typeof state>) {
  const { project, production, rollback } = data;
  return [
    project.name + '  ·  revision ' + production.revision,
    production.current ? 'Live  ' + production.current.id + '  ' + production.url : 'No live deployment.',
    production.pendingId && 'Pending  ' + production.pendingId,
    rollback && 'Rollback target  ' + rollback.id,
    'Automatic production assignment ' + (production.autoAssign ? 'enabled' : 'paused'),
  ].filter(Boolean).join('\n');
}

async function change(action: Action, selected: string | undefined, options: Options) {
  const project = projectId(options.project);
  const path = '/projects/' + project + '/production';
  const { production, rollback } = await api(path, state);
  if (options.revision !== undefined && options.revision !== String(production.revision)) {
    throw new CliError('STALE_REVISION', 'Production changed. Check marcel production.');
  }
  const deploymentId = action === 'rollback' ? selected ?? rollback?.id : selected;
  if (action !== 'resume' && !deploymentId) throw new CliError('NO_ROLLBACK', 'No previous production deployment is available.');
  if (deploymentId && !z.uuid().safeParse(deploymentId).success) throw new CliError('INVALID_ID', 'Use a deployment ID.');
  const requestId = action === 'promote' ? options.requestId ?? randomUUID() : undefined;
  if (requestId !== undefined && !z.uuid().safeParse(requestId).success) throw new CliError('INVALID_REQUEST_ID', 'Use a UUID for --request-id.');
  const body = { action, deploymentId, requestId, revision: production.revision };
  const target = await api(path + '/plan', plan, { body });
  const effect = action === 'resume' ? 'Resume automatic production assignment'
    : action === 'rollback' ? 'Restore the previous build and pause automatic assignment'
    : target.rebuild ? 'Rebuild with production variables and publish' : 'Publish the existing production build';
  const message = [
    effect + ' for ' + target.name + ' (' + project + ')',
    production.current && 'Live  ' + production.current.id + '  ' + production.url,
    'Target  ' + target.id + (target.commitSha ? '  ' + target.commitSha.slice(0, 12) : ''),
    production.pendingId && action !== 'resume' && 'Supersedes pending release ' + production.pendingId,
    !production.autoAssign && action === 'promote' && 'Automatic assignment will remain paused.',
  ].filter(Boolean).join('\n');
  if (options.dryRun) return output({ ...body, ...target, projectId: project, production, dryRun: true }, message + '\nDry run. No changes.');
  await confirmAction(message + '\nContinue?', options.yes);
  progress(message);
  if (requestId) progress('Request ID  ' + requestId);
  const change = await api(path, result, { body });
  if (change.queued) {
    const item = await inspect(project, change.id, options);
    if (options.wait && item.status === 'ready' && !item.productionUrl) {
      progress('The build is ready but another release took precedence. Check marcel production.');
      process.exitCode = 1;
    }
    return;
  }
  const current = await api(path, state);
  output({ ...current, action, id: change.id }, describe(current));
  if (current.production.current?.id !== change.id) process.exitCode = 1;
}

function writeOptions(command: Command) {
  return command.option('--project <uuid>', 'Override the linked project')
    .option('--revision <number>', 'Require this production revision')
    .option('--dry-run', 'Check the target without making changes')
    .option('-y, --yes', 'Confirm the production change');
}

export function releaseCommands(program: Command) {
  program.command('production').alias('releases').description('Show live and pending builds, rollback target and production history')
    .option('--project <uuid>').option('--page <number>', 'Release history page', '1')
    .action(async options => {
      const data = await api('/projects/' + projectId(options.project) + '/production?page=' + encodeURIComponent(options.page), state);
      const rows = data.releases.map(row => [row.revision, row.action, row.deploymentId, row.commitSha.slice(0, 7), row.createdAt].join('  '));
      output(data, [describe(data), ...rows].join('\n'));
    });
  writeOptions(timeoutOption(program.command('promote <id>').description('Publish a ready build, rebuilding previews with production variables')))
    .option('--request-id <uuid>', 'Reuse a preview promotion request on retry')
    .option('--no-wait', 'Return once a production rebuild is queued')
    .action(async (id, options) => change('promote', id, options));
  writeOptions(program.command('rollback [id]').description('Restore a previous production deployment and pause automatic assignment'))
    .action(async (id, options) => change('rollback', id, options));
  writeOptions(program.command('resume').description('Re-enable automatic assignment for future production builds'))
    .action(async options => change('resume', undefined, options));
}
