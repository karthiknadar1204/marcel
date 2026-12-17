import { pageOptions, pagination } from '../config/pagination.js';
import { confirm, isCancel } from '@clack/prompts';
import type { Command } from 'commander';
import { z } from 'zod';
import { api, identity } from '../api/client.js';
import { git, repositoryName, revision } from '../config/git.js';
import { projectId, saveLink } from '../config/project.js';
import { apiOrigin } from '../config/origin.js';
import { clean, CliError, machine, output, progress } from '../output/index.js';

export const project = z.object({
  id: z.uuid(), name: z.string(), root: z.string(), repository: z.string(), productionBranch: z.string(),
  framework: z.string().nullable(), packageManager: z.string().nullable(), automaticBuilds: z.boolean(),
});
const listing = z.object({ projects: z.array(project), hasMore: z.boolean() });

function describe(item: z.infer<typeof project>) {
  return [item.name, item.repository, item.root, item.framework, item.packageManager,
    'Production branch ' + item.productionBranch, item.automaticBuilds ? 'Git auto-deploys enabled' : 'Manual deployments'].filter(Boolean).join('  ·  ');
}

export async function confirmAction(message: string, yes: boolean | undefined) {
  if (yes) return;
  if (!process.stdin.isTTY || !process.stdout.isTTY || machine) {
    throw new CliError('CONFIRMATION_REQUIRED', message + ' Pass --yes to confirm.');
  }
  const accepted = await confirm({ message: clean(message), initialValue: false });
  if (isCancel(accepted) || !accepted) throw new CliError('CANCELED', 'Canceled.');
}

type LinkOptions = { repo?: string; root: string; name?: string; project?: string; account?: string; yes?: boolean; dryRun?: boolean };

async function link(options: LinkOptions) {
  const repository = options.repo ?? repositoryName(git('remote', 'get-url', 'origin'));
  const root = options.root.split('/').filter(part => part && part !== '.').join('/') || './';
  if (options.root.startsWith('/') || root.split('/').includes('..')) throw new CliError('INVALID_ROOT', 'Use a directory relative to the repository.');
  const me = await api('/me', identity);
  const selected = options.project ?? me.projectId;
  const params = new URLSearchParams({ repository, root });
  let item = selected ? await api('/projects/' + projectId(selected), project) :
    (await api('/projects?' + params, listing)).projects[0];
  let created = false;
  if (!item) {
    const name = options.name ?? repository.split('/')[1];
    const source = revision();
    if (options.dryRun) {
      const plan = await api('/projects', z.object({
        name: z.string(), repository: z.string(), root: z.string(), dryRun: z.literal(true),
        framework: z.string(), commitSha: z.string(),
      }), { body: { repository, root, name, revision: source, githubAccountId: options.account, dryRun: true } });
      return output({ ...plan, workspace: me.workspace, create: true }, 'Would create and link ' + me.workspace + '/' + name);
    }
    await confirmAction('Create ' + name + ' in ' + me.workspace + ' from ' + repository + ' (' + root + ') without deploying?', options.yes);
    progress('Checking GitHub access and detecting the framework…');
    const result = await api('/projects', z.object({ project, created: z.boolean() }), {
      body: { repository, root, name, revision: source, githubAccountId: options.account },
    });
    item = result.project;
    created = result.created;
  }
  if (item.repository.toLowerCase() !== repository.toLowerCase() || item.root !== root) {
    throw new CliError('PROJECT_MISMATCH', 'Repository or root does not match the selected project.');
  }
  if (options.dryRun) return output({ dryRun: true, workspace: me.workspace, project: item, create: false },
    'Would link ' + me.workspace + '/' + item.name);
  saveLink({ projectId: item.id, repository: item.repository, workspace: me.workspace, root, origin: apiOrigin() });
  output({ workspace: me.workspace, project: item, created }, 'Linked ' + me.workspace + '/' + item.name + '\n' + describe(item) + '\nRun marcel deploy to create a preview.');
}

export function projectCommands(program: Command) {
  program.command('link').description('Link a GitHub repository without deploying')
    .option('--project <uuid>', 'Existing project ID').option('--name <name>', 'New project name')
    .option('--root <directory>', 'Source directory relative to the Git root', './')
    .option('--repo <owner/repo>', 'Override origin detection').option('--account <id>', 'Connected GitHub account ID')
    .option('--dry-run', 'Review the link without creating a project or writing local files')
    .option('-y, --yes', 'Allow creating a new project').action(link);
  pageOptions(program.command('projects').description('List workspace projects'))
    .action(async options => {
      const params = pagination(options);
      const me = await api('/me', identity);
      const data = me.projectId ? { projects: options.page === '1' ? [await api('/projects/' + me.projectId, project)] : [], hasMore: false } :
        await api('/projects?' + params, listing);
      output(data, data.projects.map(item => item.id + '  ' + describe(item)).join('\n') || 'No projects yet.');
    });
  program.command('project').description('Inspect the linked project').option('--project <uuid>').action(async options => {
    const item = await api('/projects/' + projectId(options.project), project);
    output(item, describe(item) + '\n' + item.id);
  });
}
