import { limitOption } from '../config/pagination.js';
import { setTimeout as delay } from 'node:timers/promises';
import type { Command } from 'commander';
import { z } from 'zod';
import { api } from '../api/client.js';
import { checkHttps, domains, findDomain, hostname, type DomainList } from '../api/domains.js';
import { projectId } from '../config/project.js';
import { describeDomain, failedCertificate, listDomains } from '../output/domains.js';
import { CliError, fail, jsonl, machine, output, progress } from '../output/index.js';
import { timeoutOption } from './deployments.js';
import { confirmAction } from './projects.js';

const saved = z.object({ saved: z.literal(true), id: z.uuid() });
type Options = {
  project?: string; yes?: boolean; dryRun?: boolean; selfHosted?: boolean; wait?: boolean; timeout: number;
};
type Action = 'add' | 'verify' | 'remove' | 'primary' | 'redirect';

function plan(action: Action, data: DomainList, name: string, options: Options, toggle?: string) {
  if (action === 'add') {
    if (data.custom.some(row => row.hostname === name)) {
      throw new CliError('DOMAIN_EXISTS', name + ' already exists. Use marcel domains inspect to view its status.');
    }
    if (options.selfHosted && name.startsWith('*.')) throw new CliError('INVALID_MODE', 'Wildcard domains require managed DNS.');
    return { action, hostname: name, mode: options.selfHosted ? 'self-hosted' : 'cloudfront' };
  }
  const { id, removing } = findDomain(data, name);
  if (removing && action !== 'verify' && action !== 'remove') throw new CliError('REMOVING', name + ' is being removed.');
  if (action === 'redirect') {
    if (toggle !== 'on' && toggle !== 'off') throw new CliError('USAGE', 'Choose on or off.');
    return { action, id, enabled: toggle === 'on' };
  }
  return { action: action === 'verify' ? 'check' : action, id };
}

function reportError(error: CliError, data: DomainList, name: string, project: string) {
  const report = describeDomain(findDomain(data, name), data.productionReady, project);
  if (!machine) output(report.data, report.text);
  fail(error, report.data);
}

async function submit(path: string, body: object, id: string | undefined, removing: boolean, signal: AbortSignal | undefined) {
  try {
    const result = await api(path, saved, { body, signal });
    if (id && id !== result.id) throw new CliError('DOMAIN_CHANGED', 'The domain connection changed. Run marcel domains list.');
    return { id: result.id };
  } catch (error) {
    if (!(error instanceof CliError) || !id) throw error;
    if (removing && error.code === 'HTTP_404') return { id };
    if (!removing && error.code === 'HTTP_422') return { id, pending: error };
    throw error;
  }
}

async function change(action: Action, input: string, options: Options, toggle?: string) {
  const name = hostname(input);
  const project = projectId(options.project);
  const path = '/projects/' + project + '/domains';
  let data = await api(path, domains);
  const request = plan(action, data, name, options, toggle);
  const removing = action === 'remove' || !!data.custom.find(row => row.hostname === name)?.removing;
  const label = action === 'remove' ? 'Disconnect' : action === 'primary' ? 'Make primary' :
    action === 'redirect' ? 'Turn redirects ' + toggle + ' for' : action === 'add' ? 'Connect' : 'Verify';
  const message = label + ' ' + name + ' for project ' + project + ' (' + data.production.generatedUrl + ')';
  if (options.dryRun) return output({ ...request, projectId: project, dryRun: true }, message + '\nDry run. No changes.');
  await confirmAction(message + '?', options.yes);

  const deadline = options.wait ? AbortSignal.timeout(options.timeout * 1000) : undefined;
  let body: object = request;
  let id = request.id;
  let previous = '';
  let interval = 3000;
  try {
    while (true) {
      const signal = deadline && AbortSignal.any([deadline, AbortSignal.timeout(60_000)]);
      const result = await submit(path, body, id, removing, signal);
      id = result.id;
      let pending = result.pending;
      data = await api(path, domains, { signal });
      const row = data.custom.find(item => item.hostname === name);
      if (removing && !row) {
        return output({ projectId: project, hostname: name, id, removed: true },
          'Disconnected ' + name + '. Remove its DNS records unless you are reassigning it.');
      }
      if (!row || id !== row.id || (!removing && row.removing)) {
        throw new CliError('DOMAIN_CHANGED', 'The domain connection changed. Run marcel domains list.');
      }
      const report = describeDomain(row, data.productionReady, project);
      if (row.active && !name.startsWith('*.') && (action === 'verify' || action === 'add')) {
        const httpStatus = await checkHttps(name, deadline);
        if (httpStatus) return output({ ...report.data, httpStatus }, report.text + '  HTTP ' + httpStatus);
        pending = new CliError('HTTPS_UNREACHABLE', 'CloudFront is active. The HTTPS request from this machine failed.');
      }
      if (pending && !options.wait) return reportError(pending, data, name, project);
      if (!removing && failedCertificate(row)) {
        return reportError(new CliError('CERTIFICATE_FAILED', 'Certificate status is ' + row.tls + '.'), data, name, project);
      }
      if (!options.wait || (row.active && !pending)) return output(report.data, report.text);
      if (!removing && row.verified && !data.productionReady) {
        return reportError(new CliError('PRODUCTION_REQUIRED', 'Deploy the project to production first.'), data, name, project);
      }
      const status = [report.text, pending?.message].filter(Boolean).join('\n');
      if (status !== previous) {
        if (jsonl) output({ type: 'progress', ...report.data, pending: pending?.message }, '');
        else progress(status);
        previous = status;
        interval = 3000;
      }
      await delay(interval, undefined, { signal: deadline });
      interval = Math.min(15000, interval * 2);
      body = { action: 'check', id };
    }
  } catch (error) {
    if (!deadline?.aborted) throw error;
    const timeout = new CliError('TIMEOUT', 'Stopped waiting. Check the current state with marcel domains list.');
    if (!data.custom.some(row => row.hostname === name)) throw timeout;
    reportError(timeout, data, name, project);
  }
}

function scoped(command: Command) {
  return command.option('--project <uuid>', 'Override the linked project');
}

function write(command: Command) {
  return scoped(command).option('--dry-run', 'Show the requested action without making changes')
    .option('-y, --yes', 'Confirm the domain change');
}

export function domainCommands(program: Command) {
  const group = program.command('domains').description('Manage production domains and DNS verification');
  limitOption(scoped(group.command('list').alias('ls').description('Show production, branch and custom domains')))
    .action(async options => {
      const data = await api('/projects/' + projectId(options.project) + '/domains', domains);
      const result = { ...data, branches: data.branches.slice(0, options.limit), custom: data.custom.slice(0, options.limit) };
      output(result, listDomains(result));
    });
  scoped(group.command('inspect <hostname>').description('Show DNS records and HTTPS status'))
    .action(async (input, options) => {
      const name = hostname(input);
      const project = projectId(options.project);
      const data = await api('/projects/' + project + '/domains', domains);
      const report = describeDomain(findDomain(data, name), data.productionReady, project);
      output(report.data, report.text);
    });
  for (const action of ['add', 'verify', 'remove'] as const) {
    const description = {
      add: 'Connect a hostname and show ownership records',
      verify: 'Check DNS and advance CloudFront setup or pending removal',
      remove: 'Disconnect a hostname without deleting the project or DNS records',
    };
    const command = timeoutOption(write(group.command(action + ' <hostname>').description(description[action])))
      .option('--wait', 'Wait until active or disconnected');
    if (action === 'add') command.option('--self-hosted', 'Validate HTTPS on the current host before switching DNS');
    command.action(async (input, options) => change(action, input, options));
  }
  write(group.command('primary <hostname>').description('Make a connected domain primary'))
    .action(async (input, options) => change('primary', input, options));
  write(group.command('redirect <hostname> <on|off>').description('Redirect a secondary hostname to the primary domain'))
    .action(async (input, toggle, options) => change('redirect', input, options, toggle));
}
