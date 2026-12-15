import { z } from 'zod';
import type { GitHubSource } from './github-source';

const comparison = z.object({
  status: z.literal('ahead'),
  files: z.array(z.object({ filename: z.string(), previous_filename: z.string().optional() })).min(1).max(299),
});

export function onlySiblingApps(root: string, response: unknown) {
  const index = root.lastIndexOf('/');
  if (index < 1 || root === './') return false;
  const parent = root.slice(0, index + 1);
  const diff = comparison.safeParse(response);
  if (!diff.success) return false;
  const sibling = (file: string) => file.startsWith(parent) && !file.startsWith(root + '/') && file.slice(parent.length).includes('/');
  return diff.data.files.every(file => sibling(file.filename) && (!file.previous_filename || sibling(file.previous_filename)));
}

export async function unchanged(source: GitHubSource, root: string, last: string, head: string) {
  try {
    const response = await source.request('/compare/' + last + '...' + head + '?per_page=1');
    return onlySiblingApps(root, await response.json());
  } catch {
    return false;
  }
}
