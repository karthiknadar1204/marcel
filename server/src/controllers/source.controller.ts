import type { Handler } from 'hono';
import type { SourceEnv } from '../middleware/source';
import { inspectSource } from '../services/framework';
import { directory } from '../validators/project';
import { branchName, sha, sourceParams } from '../validators/source';

const detectParams = sourceParams.extend({ branch: branchName, sha, root: directory });

export const branches: Handler<SourceEnv> = async c => c.json(await c.get('source').branches(c.get('page')));

export const commits: Handler<SourceEnv> = async c => {
  const branch = branchName.safeParse(c.req.query('branch'));
  if (!branch.success) return c.json({ error: 'Select a valid branch.' }, 400);
  return c.json(await c.get('source').commits(branch.data, c.get('page')));
};

export const detectFramework: Handler<SourceEnv> = async c => {
  const params = detectParams.safeParse(c.req.query());
  if (!params.success) return c.json({ error: 'Select a valid directory, branch and commit.' }, 400);
  const { branch, sha: id, root } = params.data;
  return c.json(await inspectSource(c.get('source'), root, { branch, sha: id }));
};
