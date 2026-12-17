import { stripVTControlCharacters } from 'node:util';

export class CliError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

export const json = process.argv.includes('--json');
export const jsonl = process.argv.includes('--jsonl');
export const machine = json || jsonl;

export function clean(text: string) {
  return stripVTControlCharacters(text).replace(/[\p{Cc}\p{Cf}]/gu, ch => ch === '\n' ? '\n' : '');
}

export function output(value: unknown, human: string) {
  console.log(machine ? JSON.stringify(value) : clean(human));
}

export function progress(message: string) {
  if (!machine) console.error(clean(message));
}

export function fail(error: unknown) {
  const code = error instanceof CliError ? error.code : 'CLI_ERROR';
  const message = error instanceof Error ? clean(error.message) : 'Command failed.';
  if (machine) console.log(JSON.stringify({ error: { code, message } }));
  else console.error(message);
  process.exitCode = 1;
}
