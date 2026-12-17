import { z } from 'zod';
import { credential } from '../auth/store.js';
import { apiOrigin } from '../config/origin.js';
import { CliError } from '../output/index.js';

interface Options {
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export async function request(path: string, options: Options) {
  const token = options.token === undefined ? await credential() : options.token;
  const origin = apiOrigin();
  const url = new URL('/api/v1/cli' + path, origin);
  if (!url.pathname.startsWith('/api/v1/cli/')) throw new CliError('INVALID_PATH', 'Invalid API path.');
  const response = await fetch(url, {
    method: options.body === undefined ? 'GET' : 'POST',
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(options.body !== undefined && { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
    redirect: 'error',
    body: JSON.stringify(options.body),
    signal: options.signal ?? AbortSignal.timeout(60_000),
  }).catch(() => { throw new CliError('CONNECTION_FAILED', 'Cannot reach Marcel at ' + origin + '. Run marcel doctor.'); });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    const message = typeof result?.error === 'string' ? result.error : 'Request failed (' + response.status + ').';
    if (response.status === 403 && /Permission required:|require deployments:production|Missing deployment permission/.test(message)) {
      const hint = process.env.MARCEL_TOKEN ? 'Supply a MARCEL_TOKEN with the required scope.'
        : 'Run marcel login to review permissions.' + (message.includes('production') ? ' Enable production access.' : '');
      const domains = message.includes('domains:write') && !process.env.MARCEL_TOKEN;
      throw new CliError('HTTP_403', message.replace(/\.?$/, '.') + ' ' + hint + (domains ? ' Enable domain changes.' : ''));
    }
    throw new CliError('HTTP_' + response.status, message);
  }
  return response;
}

export async function api<T>(path: string, schema: z.ZodType<T>, options: Options = {}) {
  const response = await request(path, options);
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new CliError('INVALID_RESPONSE', 'Unexpected response from Marcel at ' + path.split('?')[0] + '.');
  return parsed.data;
}

export const identity = z.object({
  workspace: z.string(), id: z.uuid(), expiresAt: z.string(), scopes: z.array(z.string()), projectId: z.uuid().nullable(),
});
