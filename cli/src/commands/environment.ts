import { limitOption } from '../config/pagination.js';
import type { Command } from 'commander';
import { z } from 'zod';
import { api } from '../api/client.js';
import { importVariables, readValue, validateKey } from '../config/environment.js';
import { projectId } from '../config/project.js';
import { CliError, output, progress } from '../output/index.js';
import { confirmAction } from './projects.js';

const scope = z.enum(['preview', 'production', 'both']);
const metadata = z.object({
  name: z.string(), projectId: z.uuid(), revision: z.string(),
  variables: z.array(z.object({ key: z.string(), target: scope })),
});
const result = metadata.pick({ name: true, projectId: true }).extend({
  dryRun: z.boolean(), target: scope,
  changes: z.array(z.object({ key: z.string(), action: z.enum(['add', 'update', 'remove']) })),
});
type Options = { project?: string; limit?: number; env?: string; yes?: boolean; dryRun?: boolean; force?: boolean; empty?: boolean };
type Operation = 'add' | 'set' | 'remove' | 'import';

function targetOf(selected: string | undefined, opts: Options) {
  if (selected && opts.env) throw new CliError('INVALID_ENV', 'Specify the target once.');
  const parsed = scope.safeParse(selected ?? opts.env);
  if (!parsed.success) throw new CliError('INVALID_ENV', 'Choose preview, production or both.');
  return parsed.data;
}

async function list(selected: string | undefined, opts: Options) {
  const target = selected || opts.env ? targetOf(selected, opts) : undefined;
  const data = await api('/projects/' + projectId(opts.project) + '/environment', metadata);
  const variables = data.variables.filter(row => !target || row.target === target || row.target === 'both');
  const page = variables.slice(0, opts.limit);
  output({ ...data, variables: page }, page.map(row => row.key + '  ' + row.target).join('\n') || 'No environment variables.');
}

async function change(operation: Operation, input: string, selected: string | undefined, opts: Options) {
  const target = targetOf(selected, opts);
  if (operation !== 'import') validateKey(input);
  const project = projectId(opts.project);
  const path = '/projects/' + project + '/environment';
  const entries = operation === 'import' ? await importVariables(input) : [{ key: input }];
  const { revision } = await api(path, metadata);
  const action = operation === 'import' ? opts.force ? 'set' : 'add' : operation;
  const params = { target, revision, action };
  const plan = await api(path, result, {
    body: { ...params, entries: entries.map(({ key }) => ({ key })), dryRun: true },
  });
  const description = [
    plan.name + ' (' + project + ')  ·  ' + target,
    ...plan.changes.map(change => change.action + '  ' + change.key),
  ].join('\n');
  if (opts.dryRun) return output(plan, description + '\nDry run. No changes.');
  await confirmAction(description + '\nApply to future builds?', opts.yes);
  progress(description);
  const values = operation === 'add' || operation === 'set'
    ? [{ key: input, value: opts.empty ? '' : await readValue(input) }]
    : entries;
  const applied = await api(path, result, { body: { ...params, entries: values, dryRun: false } });
  const count = applied.changes.length;
  output(applied, 'Saved ' + count + (count === 1 ? ' change' : ' changes') + ' for ' + target + '. Redeploy to apply.');
}

function options(command: Command) {
  return command.option('--project <uuid>', 'Override the linked project')
    .option('--env <target>', 'Target preview, production or both instead of a positional target');
}

export function environmentCommands(program: Command) {
  const env = program.command('env').description('Manage variables for future builds without printing values');
  limitOption(options(env.command('list [target]').alias('ls').description('List variable names and targets'))).action(list);
  const actions = {
    add: 'Create a variable from stdin or a hidden prompt',
    set: 'Create or replace a variable from stdin or a hidden prompt',
    import: 'Import a dotenv file or - for stdin, preserving unrelated keys',
    remove: 'Remove a key only from the specified environments',
  };
  for (const operation of Object.keys(actions) as Operation[]) {
    const argument = operation === 'import' ? '<file>' : '<key>';
    const command = options(env.command(operation + ' ' + argument + ' [target]').description(actions[operation]))
      .option('--dry-run', 'Check names and conflicts without sending values')
      .option('-y, --yes', 'Confirm the changes');
    if (operation === 'remove') command.alias('rm');
    if (operation === 'import') command.option('--force', 'Replace existing keys in the target');
    if (operation === 'add' || operation === 'set') command.option('--empty', 'Set an empty value explicitly');
    command.action(async (input, target, opts) => change(operation, input, target, opts));
  }
}
