#!/usr/bin/env node
import { Command, CommanderError } from 'commander';
import { readFileSync } from 'node:fs';
import { deploymentCommands } from './commands/deployments.js';
import { projectCommands } from './commands/projects.js';
import { authCommands } from './commands/auth.js';
import { CliError, fail, machine } from './output/index.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const program = new Command().name('marcel').version(version)
  .description('Manage Marcel projects and deployments')
  .option('--json', 'Emit one JSON result for automation')
  .option('--jsonl', 'Stream deployment events as JSON lines')
  .exitOverride();

if (machine) program.configureOutput({ writeErr: () => {} });
authCommands(program);
projectCommands(program);
deploymentCommands(program);

try {
  await program.parseAsync();
} catch (error) {
  if (error instanceof CommanderError) {
    if (error.exitCode) fail(new CliError('USAGE', error.message));
  } else fail(error);
}
