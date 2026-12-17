import { isCancel, password } from '@clack/prompts';
import { readFileSync, statSync } from 'node:fs';
import { CliError, machine } from '../output/index.js';

const limit = 512 * 1024;
const maxValueLength = 65_536;
const keyPattern = /^[A-Za-z_][A-Za-z0-9_]{0,254}$/;

export function validateKey(key: string) {
  if (!keyPattern.test(key)) throw new CliError('INVALID_KEY', 'Use a variable name only. Supply its value through stdin or the hidden prompt.');
}

function validateValue(value: string) {
  if (value.includes('\0') || value.length > maxValueLength) throw new CliError('INVALID_VALUE', 'Values must be at most 65536 characters without NUL bytes.');
  return value;
}

async function readStdin() {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > limit) throw new CliError('INPUT_TOO_LARGE', 'Input exceeds 512 KiB.');
    chunks.push(chunk);
  }
  return new TextDecoder('utf8', { fatal: true }).decode(Buffer.concat(chunks));
}

export async function readValue(key: string) {
  if (!process.stdin.isTTY) {
    const input = await readStdin();
    if (!input) throw new CliError('MISSING_VALUE', 'Pipe a value to stdin or use --empty for an empty value.');
    return validateValue(input.replace(/\r?\n$/, ''));
  }
  if (machine || !process.stdout.isTTY) throw new CliError('MISSING_VALUE', 'Pipe the value to stdin.');
  const value = await password({ message: 'Value for ' + key, mask: '*' });
  if (isCancel(value)) throw new CliError('CANCELED', 'Canceled.');
  return validateValue(value);
}

export function parseVariables(text: string) {
  const values = new Map<string, string>();
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trimStart();
    if (!line || line.startsWith('#')) continue;
    const number = i + 1;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) throw new CliError('INVALID_FILE', 'Invalid assignment on line ' + number + '.');
    const key = match[1]!;
    validateKey(key);
    if (values.has(key)) throw new CliError('DUPLICATE_KEY', 'Duplicate variable on line ' + number + '.');
    let value = match[2]!;
    const quote = value[0];
    if (quote === '"' || quote === "'" || quote === '`') {
      let end = 1;
      while (true) {
        if (end >= value.length) {
          if (value.length > 2 * maxValueLength + 2) throw new CliError('INVALID_VALUE', 'Quoted value exceeds the size limit.');
          if (++i === lines.length) throw new CliError('INVALID_FILE', 'Unclosed quote on line ' + number + '.');
          value += '\n' + lines[i];
        }
        if (value[end] === quote) break;
        end += value[end] === '\\' && value[end + 1] === quote ? 2 : 1;
      }
      if (!/^\s*(#.*)?$/.test(value.slice(end + 1))) throw new CliError('INVALID_FILE', 'Unexpected text after line ' + number + '.');
      value = value.slice(1, end).replaceAll('\\' + quote, quote);
      if (quote === '"') value = value.replace(/\\n/g, '\n').replace(/\\r/g, '\r');
    } else {
      value = value.split('#', 1)[0]!.trim();
    }
    values.set(key, validateValue(value));
  }
  if (!values.size || values.size > 200) throw new CliError('INVALID_FILE', 'Import between 1 and 200 variables.');
  return Array.from(values, ([key, value]) => ({ key, value }));
}

export async function importVariables(file: string) {
  if (file === '-') {
    if (process.stdin.isTTY) throw new CliError('MISSING_FILE', 'Pipe a dotenv file to stdin.');
    return parseVariables(await readStdin());
  }
  const stats = statSync(file);
  if (!stats.isFile() || stats.size > limit) throw new CliError('INVALID_FILE', 'Use a dotenv file up to 512 KiB.');
  return parseVariables(new TextDecoder('utf8', { fatal: true }).decode(readFileSync(file)));
}
