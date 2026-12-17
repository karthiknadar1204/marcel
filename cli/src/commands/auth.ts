import { limitOption } from '../config/pagination.js';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Command } from 'commander';
import { z } from 'zod';
import { api, identity } from '../api/client.js';
import { loadProfiles, saveProfiles } from '../auth/store.js';
import { apiOrigin } from '../config/origin.js';
import { CliError, output } from '../output/index.js';

const challenge = z.object({
  device: z.string(), code: z.string(), interval: z.number().min(1), expiresAt: z.string(),
  verificationUrl: z.url({ protocol: /^https?$/ }),
});
const exchange = z.discriminatedUnion('status', [
  z.object({ status: z.literal('approved'), token: z.string() }),
  z.object({ status: z.enum(['pending', 'denied']) }),
]);
const revoked = z.object({ id: z.uuid() });

function parseScopes(value: string) {
  return value.split(',').map(scope => scope.trim());
}

async function authorize(browser: boolean, projectId?: string, scopes?: string[]) {
  const grant = await api('/device', challenge, { body: { projectId, scopes }, token: null });
  console.error('Open ' + grant.verificationUrl + ' and enter ' + grant.code + ' to authorize this terminal.');
  if (browser) {
    const { default: open } = await import('open');
    await open(grant.verificationUrl).catch(() => console.error('Open the link above in your browser.'));
  }
  while (Date.now() < Date.parse(grant.expiresAt)) {
    await sleep(grant.interval * 1000);
    const response = await api('/device/token', exchange, { body: { device: grant.device }, token: null });
    if (response.status === 'pending') continue;
    if (response.status !== 'approved') throw new CliError('DENIED', 'Access denied.');
    const token = response.token;
    const me = await api('/me', identity, { token });
    if (me.projectId !== (projectId ?? null) || (scopes && (me.scopes.length !== scopes.length || scopes.some(scope => !me.scopes.includes(scope))))) {
      await api('/logout', revoked, { token, body: {} });
      throw new CliError('SESSION_MISMATCH', 'Device authorization did not match the requested project and permissions.');
    }
    return { token, me };
  }
  throw new CliError('EXPIRED', 'Code expired. Run the command again.');
}

async function login({ browser }: { browser: boolean }) {
  const profiles = await loadProfiles();
  const { token, me } = await authorize(browser);
  const old = profiles.tokens[me.workspace];
  profiles.active = me.workspace;
  profiles.tokens[me.workspace] = token;
  try {
    await saveProfiles(profiles);
  } catch (error) {
    await api('/logout', revoked, { token, body: {} });
    throw error;
  }
  if (old) await api('/logout', revoked, { token: old, body: {} }).catch(() => console.error('Check old credentials with marcel tokens list.'));
  return output(me, 'Signed in to ' + me.workspace);
}

async function logout() {
  const profiles = await loadProfiles();
  const workspace = profiles.active;
  const token = profiles.tokens[workspace];
  if (!token) throw new CliError('LOGIN_REQUIRED', 'No active sign-in.');
  try {
    await api('/logout', revoked, { token, body: {} });
  } catch (error) {
    if (!(error instanceof CliError && error.code === 'HTTP_401')) throw error;
  }
  delete profiles.tokens[workspace];
  profiles.active = Object.keys(profiles.tokens)[0] ?? '';
  await saveProfiles(profiles);
  output({ workspace, active: profiles.active }, 'Signed out of ' + workspace);
}

export function authCommands(program: Command) {
  program.command('login').description('Authorize this device in your browser').option('--no-browser', 'Print the verification URL without opening it').action(login);
  program.command('logout').description('Revoke this sign-in and remove it from the keychain').action(logout);
  program.command('whoami').description('Show the current workspace and permissions').action(async () => {
    const me = await api('/me', identity);
    output(me, [me.workspace, me.projectId, me.scopes.join(', '), 'Expires ' + me.expiresAt].filter(Boolean).join('\n'));
  });
  program.command('switch [workspace]').description('List or select saved workspaces').action(async (workspace?: string) => {
    const profiles = await loadProfiles();
    const workspaces = Object.keys(profiles.tokens);
    if (workspace) {
      if (!workspaces.includes(workspace)) throw new CliError('UNKNOWN_WORKSPACE', 'Sign in with marcel login first.');
      await api('/me', identity, { token: profiles.tokens[workspace] });
      profiles.active = workspace;
      await saveProfiles(profiles);
    }
    output({ workspaces, active: profiles.active }, workspaces.map(name => (name === profiles.active ? '* ' : '  ') + name).join('\n') || 'No saved sign-ins.');
  });
  program.command('doctor').description('Check the API connection and current credentials').action(async () => {
    const health = await api('/health', z.object({ version: z.literal(1) }), { token: null });
    const me = await api('/me', identity);
    output({ origin: apiOrigin(), ...health, ...me }, 'API v1 reachable at ' + apiOrigin() + '\nSigned in to ' + me.workspace);
  });
  const tokens = program.command('tokens').description('Manage project-scoped automation tokens');
  const record = identity.omit({ workspace: true }).extend({ name: z.string(), createdAt: z.string() });
  tokens.command('authorize').description('Approve a one-hour project token in your browser and print it once')
    .requiredOption('--project <uuid>').option('--no-browser', 'Print the verification URL without opening it')
    .option('--scopes <list>', 'Request only these comma-separated project permissions')
    .action(async options => {
      if (!z.uuid().safeParse(options.project).success) throw new CliError('INVALID_PROJECT', 'Use a valid project ID.');
      const { token, me } = await authorize(options.browser, options.project, options.scopes === undefined ? undefined : parseScopes(options.scopes));
      output({ ...me, token }, token);
    });
  limitOption(tokens.command('list').description('List active credentials without revealing secrets')).action(async options => {
    const rows = (await api('/tokens', z.array(record))).slice(0, options.limit);
    output(rows, rows.map(item => [item.id, item.name, item.projectId ?? 'workspace', item.expiresAt].join('  ')).join('\n'));
  });
  tokens.command('create <name>').description('Print a new token once for secure storage')
    .option('--dry-run', 'Validate permissions without issuing a credential')
    .requiredOption('--project <uuid>').option('--days <days>', 'Lifetime in days, 1 to 90', '30')
    .option('--scopes <list>', 'Comma-separated permissions. Include projects:read and deployments:read when deploying', 'projects:read,deployments:read')
    .action(async (name, opts) => {
      const body = { name, projectId: opts.project, scopes: parseScopes(opts.scopes), days: Number(opts.days) };
      if (opts.dryRun) {
        const plan = await api('/tokens', record.pick({ name: true, projectId: true, scopes: true })
          .extend({ days: z.number(), dryRun: z.literal(true) }), { body: { ...body, dryRun: true } });
        return output(plan, 'Would grant ' + plan.scopes.join(', ') + ' for ' + plan.days + ' days.');
      }
      const value = await api('/tokens', record.extend({ token: z.string() }), { body });
      output(value, value.token);
    });
  tokens.command('revoke <id>').description('Revoke a credential by ID')
    .option('--dry-run', 'Look up a credential without revoking it').action(async (id, options) => {
      if (!z.uuid().safeParse(id).success) throw new CliError('INVALID_TOKEN_ID', 'Use an ID from marcel tokens list.');
      if (options.dryRun) {
        const item = (await api('/tokens', z.array(record))).find(row => row.id === id);
        if (!item) throw new CliError('HTTP_404', 'Active token not found.');
        return output({ ...item, dryRun: true }, 'Would revoke ' + item.name + ' (' + id + ').');
      }
      const result = await api('/tokens/' + id + '/revoke', revoked, { body: {} });
      output(result, 'Revoked ' + id);
    });
}
