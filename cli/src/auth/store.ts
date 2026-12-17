import { z } from 'zod';
import { apiOrigin } from '../config/origin.js';
import { CliError } from '../output/index.js';

const profiles = z.object({ active: z.string(), tokens: z.record(z.string(), z.string()) });

export function requireInteractiveCredentials() {
  if (process.env.MARCEL_TOKEN !== undefined) throw new CliError('TOKEN_OVERRIDE', 'Unset MARCEL_TOKEN before managing local sign-ins.');
}

async function keyring() {
  const { AsyncEntry } = await import('@napi-rs/keyring');
  return new AsyncEntry('Marcel CLI', apiOrigin());
}

export async function loadProfiles() {
  requireInteractiveCredentials();
  const value = await (await keyring()).getPassword();
  return value ? profiles.parse(JSON.parse(value)) : { active: '', tokens: {} as Record<string, string> };
}

export async function saveProfiles(value: z.infer<typeof profiles>) {
  const store = await keyring();
  if (value.active) await store.setPassword(JSON.stringify(value));
  else await store.deleteCredential();
}

export async function credential() {
  if (process.env.MARCEL_TOKEN !== undefined) {
    if (!process.env.MARCEL_TOKEN) throw new CliError('EMPTY_TOKEN', 'MARCEL_TOKEN is empty.');
    return process.env.MARCEL_TOKEN;
  }
  const { active, tokens } = await loadProfiles();
  const token = tokens[active];
  if (!token) throw new CliError('LOGIN_REQUIRED', 'Sign in with marcel login or set MARCEL_TOKEN.');
  return token;
}
