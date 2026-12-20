import { relative } from 'node:path';
import type { Command } from 'commander';
import { z } from 'zod';
import { site, target } from '../api/analytics.js';
import { api } from '../api/client.js';
import { git, repositoryName } from '../config/git.js';
import { projectId, readLink } from '../config/project.js';
import { applyTracker, trackerEdit, trackerTarget } from '../config/tracker.js';
import { CliError, output, progress } from '../output/index.js';
import { confirmAction, project } from './projects.js';

type Setup = {
  project?: string; env: string; domain?: string; timezone?: string; currency?: string; origin?: string;
  dryRun?: boolean; yes?: boolean; manual?: boolean; cookieless?: boolean; replaceSite?: string;
};

const details = z.object({ project, domain: z.string().nullable(), origin: z.string().nullable(), site: site.nullable() });

function collector(value: string | null) {
  if (!value || !/^https:\/\/[a-z0-9.-]+\/?$/i.test(value) || !z.url().safeParse(value).success) {
    throw new CliError('NO_COLLECTOR', 'Configure MARCEL_ANALYTICS_ORIGIN on the server or pass the HTTPS tracker host with --origin.');
  }
  return new URL(value).origin;
}

function configuration(options: Setup, info: z.infer<typeof details>) {
  const existing = info.site;
  const timezone = options.timezone ?? existing?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const currency = options.currency?.toUpperCase() ?? existing?.currency ?? 'USD';
  const domain = (options.domain ?? existing?.domain ?? info.domain)?.toLowerCase()
    .replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
  if (!domain || !z.hostname().safeParse(domain).success || domain === 'localhost' || domain.endsWith('.localhost')) {
    throw new CliError('INVALID_DOMAIN', 'Provide the deployed hostname with --domain example.com.');
  }
  if (!/^[A-Z]{3}$/.test(currency)) throw new CliError('INVALID_CURRENCY', 'Use a three-letter currency code.');
  try { new Intl.DateTimeFormat('en', { timeZone: timezone }); }
  catch { throw new CliError('INVALID_TIMEZONE', 'Use a timezone such as Asia/Kolkata.'); }
  if (existing && (domain !== existing.domain || currency !== existing.currency || timezone !== existing.timezone)) {
    throw new CliError('SITE_CONFLICT', 'This site already tracks ' + existing.domain + '. Review analytics settings before changing it.');
  }
  return { domain, timezone, currency, environment: options.env };
}

async function setup(options: Setup) {
  const link = options.project === undefined ? readLink() : null;
  const id = link?.projectId ?? projectId(options.project);
  const path = '/projects/' + id + '/analytics/setup';
  const info = await api(path + '?' + target(options.env), details);
  if (info.project.id !== id || (link && info.project.root !== link.root) ||
      (!options.manual && info.project.repository.toLowerCase() !== repositoryName(git('remote', 'get-url', 'origin')).toLowerCase())) {
    throw new CliError('WRONG_PROJECT', 'Run marcel link in the matching project repository.');
  }
  const origin = collector(options.origin ?? info.origin);
  const config = configuration(options, info);
  const { framework, repository } = info.project;
  const file = options.manual ? null : trackerTarget(git('rev-parse', '--show-toplevel'), info.project.root, framework);
  const edit = (id: string) => trackerEdit(file, origin, id, config.domain, !!options.cookieless, options.replaceSite);
  const plan = edit(info.site?.id ?? 'MARCEL_SITE_ID');
  const filename = file ? relative(file.repo, file.path) : null;
  const summary = [repository, framework, config.environment, config.domain, config.timezone, config.currency].filter(Boolean).join('  ·  ');
  const review = [summary, info.site ? 'Reuse site ' + info.site.id : 'Create analytics site',
    filename ?? 'Manual installation', ...(!file ? [plan.snippet] : plan.changes.length ?
      plan.changes.map(line => '+ ' + line) : ['Tracker already installed.'])].join('\n');
  if (options.dryRun) {
    output({ ...config, origin, repository, framework, filename, changes: plan.changes, snippet: plan.snippet,
      dryRun: true, create: !info.site }, review);
    return;
  }
  if (!info.site || plan.changes.length) {
    progress(review);
    await confirmAction('Apply analytics setup for ' + config.domain + '?', options.yes);
  }
  const selected = info.site ?? await api(path, site, { body: config });
  const change = edit(selected.id);
  const changed = !!(file && change.changes.length);
  if (changed && file && change.content) applyTracker(file, change.content);
  const next = 'Visit https://' + selected.domain + ' and run marcel analytics verify --env ' + options.env + ' --since 5m --wait';
  const action = !file ? 'Add this before </body> and deploy:\n' + change.snippet :
    changed ? 'Updated ' + filename + '. Commit, push and deploy this change.' : 'Tracker already installed.';
  output({ site: selected, created: !info.site, changed, filename, snippet: change.snippet, next },
    [summary, action, next].join('\n'));
}

export function setupCommand(parent: Command) {
  parent.command('setup').description('Review and install a tracker in the linked repository')
    .option('--project <uuid>', 'Override the linked project')
    .option('--env <environment>', 'production or preview', 'production')
    .option('--domain <hostname>', 'Public hostname (defaults to the production domain)')
    .option('--timezone <zone>', 'Site timezone (defaults to the local timezone)')
    .option('--currency <code>', 'Site currency (defaults to USD)')
    .option('--origin <url>', 'HTTPS origin serving the Marcel tracker and event endpoint')
    .option('--manual', 'Return the HTML snippet without editing a file')
    .option('--replace-site <old-id>', 'Replace only the specified Marcel tracker for the same domain and collector')
    .option('--cookieless', 'Track without writing visitor cookies')
    .option('--dry-run', 'Show the proposed setup without creating a site or editing files')
    .option('--yes', 'Approve the proposed setup').action(setup);
}
