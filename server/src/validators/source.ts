import { z } from 'zod';

export const sha = z.string().regex(/^[a-f0-9]{40}$/);
export const branchName = z.string().min(1).max(255).refine(name =>
  !name.startsWith('/') && !name.endsWith('/') && !name.includes('..') && !name.includes('//') &&
  !name.startsWith('.') && !name.includes('/.') && !/[\s\x00-\x1f~^:?*\[\\]/.test(name)
);
export const revision = z.strictObject({ branch: branchName, sha });
export type Revision = z.infer<typeof revision>;

export const sourceParams = z.object({
  account: z.string().regex(/^\d{1,24}$/),
  repository: z.coerce.number().int().positive().safe(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});
