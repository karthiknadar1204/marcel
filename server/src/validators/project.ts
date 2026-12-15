import { symmetricEncrypt } from 'better-auth/crypto';
import { z } from 'zod';
import { revision } from '../services/github-source';
import { variableTarget } from '../models';

export const directory = z.string().trim().min(1).max(1024)
  .refine(root => !root.startsWith('/') && !/[\\\x00-\x1f]/.test(root) && !root.split('/').includes('..'))
  .transform(root => root.split('/').filter(part => part && part !== '.').join('/') || './')
  .refine(root => !/^[a-z]:/i.test(root));

const variable = z.strictObject({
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

export async function encryptVariables(rows: z.infer<typeof variables>) {
  const key = process.env.PROJECT_ENCRYPTION_KEY;
  if (rows.length && (!key || key.length < 32)) throw new Error('Project encryption key missing');
  return Promise.all(rows.map(async row => ({
    key: row.key, target: row.target,
    encryptedValue: row.value === undefined ? undefined : await symmetricEncrypt({ key: key!, data: row.value }),
  })));
}
