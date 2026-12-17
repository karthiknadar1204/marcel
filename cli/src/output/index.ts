import { failure } from './errors.js';
import { stripVTControlCharacters } from 'node:util';

export class CliError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

export const json = process.argv.includes('--json');
export const jsonl = process.argv.includes('--jsonl');
export const machine = json || jsonl || process.argv[2] === 'schema';

export function clean(text: string) {
  return stripVTControlCharacters(text).replace(/[\p{Cc}\p{Cf}]/gu, ch => ch === '\n' ? '\n' : '');
}

export function output(value: unknown, human: string) {
  console.log(machine ? JSON.stringify(value) : clean(human));
}

export function progress(message: string) {
  if (!machine) console.error(clean(message));
}

export function fail(error: unknown, context?: object) {
  const code = error instanceof CliError ? error.code : 'CLI_ERROR';
  const raw = error instanceof Error ? clean(error.message) : 'Command failed.';
  const token = process.env.MARCEL_TOKEN;
  const message = (token ? raw.replaceAll(token, '[redacted]') : raw).replace(/mcl_[\w-]{43}/g, '[redacted]');
  const result = failure(code, message);
  if (machine) output({ ...context, ...(jsonl && { type: 'error' }), error: result }, '');
  else console.error(message);
  process.exitCode = result.exitCode;
}
