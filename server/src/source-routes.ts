import { Hono } from 'hono';
import { z } from 'zod';
import { auth } from './config/auth';
import { inspectSource } from './services/framework';
import { directory } from './validators/project';
import { branchName, linkedSource, sha, sourceError, type GitHubSource } from './services/github-source';

const sourceParams = z.object({
  account: z.string().regex(/^\d{1,24}$/),
  repository: z.coerce.number().int().positive().safe(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});

export const sourceRoutes = new Hono<{ Variables: { source: GitHubSource; page: number } }>();

sourceRoutes.use('*', async (c, next) => {
  c.header('Cache-Control', 'private, no-store');
  const headers = c.req.raw.headers;
  if (!await auth.api.getSession({ headers })) return c.json({ error: 'Sign in required.' }, 401);
  const params = sourceParams.safeParse(c.req.query());
  if (!params.success) return c.json({ error: 'Invalid source request.' }, 400);
  const { account, repository, page } = params.data;
  c.set('source', await linkedSource(headers, account, repository));
  c.set('page', page);
  await next();
});

sourceRoutes.onError((error, c) => {
  const failure = sourceError(error);
  return c.json({ error: failure.message }, failure.status);
});

sourceRoutes.get('/branches', async c => c.json(await c.get('source').branches(c.get('page'))));

sourceRoutes.get('/commits', async c => {
  const branch = branchName.safeParse(c.req.query('branch'));
  if (!branch.success) return c.json({ error: 'Select a valid branch.' }, 400);
  return c.json(await c.get('source').commits(branch.data, c.get('page')));
});

sourceRoutes.get('/detect', async c => {
  const params = sourceParams.extend({ branch: branchName, sha, root: directory }).safeParse(c.req.query());
  if (!params.success) return c.json({ error: 'Select a valid directory, branch and commit.' }, 400);
  const { branch, sha: id, root } = params.data;
  return c.json(await inspectSource(c.get('source'), root, { branch, sha: id }));
});
