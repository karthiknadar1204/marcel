import type { ErrorHandler, MiddlewareHandler } from 'hono';
import { linkedSource, sourceError, type GitHubSource } from '../services/github-source';
import { sourceParams } from '../validators/source';
import type { SessionEnv } from './session';

export type SourceEnv = { Variables: SessionEnv['Variables'] & { source: GitHubSource; page: number } };

export const loadSource: MiddlewareHandler<SourceEnv> = async (c, next) => {
  const params = sourceParams.safeParse(c.req.query());
  if (!params.success) return c.json({ error: 'Invalid source request.' }, 400);
  const { account, repository, page } = params.data;
  c.set('source', await linkedSource(c.req.raw.headers, account, repository));
  c.set('page', page);
  await next();
};

export const sourceErrorHandler: ErrorHandler<SourceEnv> = (error, c) => {
  const failure = sourceError(error);
  return c.json({ error: failure.message }, failure.status);
};
