import type { Command } from 'commander';
import { CliError } from '../output/index.js';

export function limitOption(command: Command) {
  return command.option('--limit <count>', 'Return 1 to 100 entries', value => {
    if (!/^([1-9]\d?|100)$/.test(value)) throw new CliError('INVALID_LIMIT', 'Choose 1 to 100 entries.');
    return Number(value);
  });
}

export function pageOptions(command: Command) {
  return limitOption(command).option('--page <number>', 'Page number', '1');
}

export function pagination({ page, limit }: { page: string; limit?: number }) {
  if (!/^[1-9]\d*$/.test(page) || Number(page) > 100000) throw new CliError('USAGE', 'Use a page number from 1 to 100000.');
  const query = new URLSearchParams({ page });
  if (limit !== undefined) query.set('limit', String(limit));
  return query;
}
