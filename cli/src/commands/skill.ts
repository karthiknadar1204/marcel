import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Option, type Command } from 'commander';
import { CliError, output } from '../output/index.js';

const directories = { codex: '.codex', claude: '.claude', cursor: '.cursor', agents: '.agents' };

export function skillCommand(program: Command) {
  program.command('skill').description('Read or install the bundled Marcel agent skill')
    .addOption(new Option('--install <agent>', 'Install for the current user').choices(Object.keys(directories)))
    .action(({ install }: { install?: keyof typeof directories }) => {
      const markdown = readFileSync(new URL('../skills/marcel/SKILL.md', import.meta.url), 'utf8');
      if (!install) return output({ markdown }, markdown);

      const directory = join(homedir(), directories[install], 'skills', 'marcel');
      const path = join(directory, 'SKILL.md');
      mkdirSync(directory, { recursive: true });
      try {
        writeFileSync(path, markdown, { flag: 'wx' });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        if (readFileSync(path, 'utf8') !== markdown) {
          throw new CliError('SKILL_CONFLICT', 'Existing skill differs at ' + path + '. Compare it with marcel skill before replacing it.');
        }
        return output({ path, installed: false }, 'Already installed at ' + path);
      }
      output({ path, installed: true }, 'Installed ' + path);
    });
}
