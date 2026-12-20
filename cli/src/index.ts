#!/usr/bin/env node
import { schemaCommand } from './commands/schema.js';
import { skillCommand } from './commands/skill.js';
import { Command, CommanderError } from 'commander';
import { readFileSync } from 'node:fs';
import { analyticsCommands } from './commands/analytics.js';
import { metricCommands } from './commands/metrics.js';
import { runtimeCommands } from './commands/runtime.js';
import { domainCommands } from './commands/domains.js';
import { environmentCommands } from './commands/environment.js';
import { releaseCommands } from './commands/releases.js';
import { deploymentCommands } from './commands/deployments.js';
import { projectCommands } from './commands/projects.js';
import { authCommands } from './commands/auth.js';
import { CliError, fail, json, jsonl, machine } from './output/index.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const program = new Command().name('marcel').version(version)
  .description('Manage Marcel projects and deployments')
  .option('--json', 'Emit one JSON result for automation')
  .option('--jsonl', 'Stream progress events as JSON lines')
  .exitOverride();

let help = '';
program.configureOutput({ writeErr: () => {}, ...(machine && { writeOut: (text: string) => { help += text; } }) });
schemaCommand(program);
skillCommand(program);
authCommands(program);
projectCommands(program);
deploymentCommands(program);
releaseCommands(program);
environmentCommands(program);
domainCommands(program);
runtimeCommands(program);
metricCommands(program);
analyticsCommands(program);

try {
  if (json && jsonl) throw new CliError('USAGE', 'Choose either --json or --jsonl.');
  await program.parseAsync();
} catch (error) {
  if (error instanceof CommanderError) {
    if (!machine && error.code === 'commander.help') console.log(program.helpInformation());
    else if (error.exitCode) {
      const message = error.code === 'commander.help' ? 'Choose a command with marcel --help.' : error.message;
      fail(new CliError('USAGE', message));
    } else if (machine) console.log(JSON.stringify(error.code === 'commander.version' ? { version } : { help }));
  } else fail(error);
}
