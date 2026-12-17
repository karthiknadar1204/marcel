import type { Command } from 'commander';
import { exitCodes } from '../output/errors.js';
import { CliError } from '../output/index.js';

function describe(command: Command, path: string[]) {
  const inherited = command.parent?.options.filter(option => option.long === '--project') ?? [];
  const options = [...command.options, ...inherited].map(option => ({
    flags: option.flags, name: option.long ?? option.short, description: option.description,
    required: option.mandatory, value: option.required ? 'required' : option.optional ? 'optional' : 'none',
    default: option.defaultValue ?? (option.negate ? true : undefined), choices: option.argChoices,
    variadic: !!option.variadic, negated: option.negate, repeatable: ['--step', '--filter'].includes(option.long ?? ''),
  }));
  return {
    path: path.join(' '), aliases: command.aliases(), description: command.description(),
    arguments: command.registeredArguments.map(arg => ({
      name: arg.name(), required: arg.required, variadic: arg.variadic, description: arg.description,
      default: arg.defaultValue, choices: arg.argChoices,
    })),
    options, subcommands: command.commands.map(child => child.name()),
  };
}

function catalog(root: Command, parts: string[]) {
  let selected = root;
  const path = [];
  for (const part of parts) {
    const child = selected.commands.find(cmd => cmd.name() === part || cmd.aliases().includes(part));
    if (!child) throw new CliError('USAGE', 'Unknown command path. Run marcel schema to list commands.');
    selected = child;
    path.push(selected.name());
  }
  const commands: ReturnType<typeof describe>[] = [];
  function visit(command: Command, names: string[]) {
    if (names.length) commands.push(describe(command, names));
    for (const child of command.commands) visit(child, [...names, child.name()]);
  }
  visit(selected, path);
  return {
    schemaVersion: 1, name: root.name(), version: root.version(), exitCodes,
    globalOptions: describe(root, []).options,
    permissions: {
      project: ['projects:read'], history: ['deployments:read'],
      preview: ['projects:read', 'deployments:read', 'deployments:preview'],
      production: ['projects:read', 'deployments:read', 'deployments:production'],
      buildLogs: ['deployments:read', 'logs:read'], runtimeLogsAndTraces: ['logs:read'],
      metrics: ['observability:read'], analytics: ['analytics:read'], revenue: ['analytics:read', 'revenue:read'],
      analyticsSetup: ['projects:read', 'analytics:read', 'analytics:write'],
      environment: ['environment:read'], environmentChanges: ['environment:read', 'environment:write'],
      domains: ['domains:read'], domainChanges: ['domains:read', 'domains:write'],
      productionVariablesAndSetupAlsoRequire: ['deployments:production'],
    },
    commands,
  };
}

export function schemaCommand(program: Command) {
  program.command('schema [command...]').description('Print the command catalog or a specific command as JSON')
    .action((parts: string[]) => {
      const path = parts.flatMap(part => part.trim().split(/\s+/));
      console.log(JSON.stringify(catalog(program, path)));
    });
}
