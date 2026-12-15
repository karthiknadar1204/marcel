import { Hono } from 'hono';
import { z } from 'zod';
import { bodyLimit } from 'hono/body-limit';
import type { AppEnv } from '../analytics/env';
import { sites } from '../analytics/sites';
import { validateMutation, projectErrorHandler } from '../middleware/project';
import { requireSession } from '../middleware/session';
import { findProjectName } from '../repositories/project';

export const analyticsRoutes = new Hono<AppEnv>();
analyticsRoutes.onError(projectErrorHandler);
analyticsRoutes.use('*', requireSession('Sign in to access project analytics.'), validateMutation, bodyLimit({maxSize: 2 * 1024 * 1024}));
analyticsRoutes.use('*', async (c,next) => {
  const id = c.req.param('projectId');
  if (!id || !z.uuid().safeParse(id).success || !(await findProjectName(c.get('userId'),id))) {
    return c.json({error:'Project not found.'},404);
  }
  await next();
});
analyticsRoutes.route('/sites', sites);
