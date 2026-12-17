import { z } from 'zod';
import { revision } from './source';
import { deploymentEnvironment, deploymentStatus, variableTarget } from '../models';

export const directory = z.string().trim().min(1).max(1024)
  .refine(root => !root.startsWith('/') && !/[\\\x00-\x1f]/.test(root) && !root.split('/').includes('..'))
  .transform(root => root.split('/').filter(part => part && part !== '.').join('/') || './')
  .refine(root => !/^[a-z]:/i.test(root));

export const variable = z.strictObject({
  key: z.string().trim().max(255).regex(/^[A-Za-z_][A-Za-z0-9_]*$/),
  target: z.enum(variableTarget.enumValues),
  value: z.string().max(65536).optional(),
});

const variables = z.array(variable).max(200).refine(rows => {
  const seen = new Set<string>();
  for (const row of rows) {
    const targets = row.target === 'both' ? ['production', 'preview'] : [row.target];
    for (const target of targets) {
      const id = `${row.key}:${target}`;
      if (seen.has(id)) return false;
      seen.add(id);
    }
  }
  return true;
}, 'Use each variable name only once per environment.');

export const projectSettings = z.strictObject({
  name: z.string().trim().min(1).max(100).regex(/^[^\x00-\x1f\x7f]+$/),
  root: directory,
  revision,
  variables,
});

export const projectImport = projectSettings.extend({
  githubAccountId: z.string().regex(/^\d{1,24}$/),
  repositoryId: z.int().positive(),
}).refine(input => input.variables.every(row => row.value !== undefined));

export type ProjectImport = z.infer<typeof projectImport>;
export type ProjectSettings = z.infer<typeof projectSettings>;

const page = z.coerce.number().int().min(1).max(100000).default(1);
const search = z.string().trim().max(120).optional();
const status = z.enum(deploymentStatus.enumValues).optional();

export const projectQuery = z.object({
  page, q: search, status, view: z.enum(['cards', 'overview']).default('overview'),
  sort: z.enum(['recent', 'name']).default('recent'),
});
export const historyQuery = z.object({
  page, q: search, status, view: z.enum(['deployments', 'releases']).default('deployments'),
  environment: z.enum(deploymentEnvironment.enumValues).optional(),
  days: z.enum(['1', '7', '30']).optional(),
});

export type ProjectQuery = z.infer<typeof projectQuery>;
export type HistoryQuery = z.infer<typeof historyQuery>;
