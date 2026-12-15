import { Hono } from 'hono';
import { branches, commits, detectFramework } from '../controllers/source.controller';
import { requireSession } from '../middleware/session';
import { loadSource, sourceErrorHandler, type SourceEnv } from '../middleware/source';

export const sourceRoutes = new Hono<SourceEnv>();

sourceRoutes.use('*', requireSession('Sign in required.'), loadSource);
sourceRoutes.onError(sourceErrorHandler);
sourceRoutes.get('/branches', branches);
sourceRoutes.get('/commits', commits);
sourceRoutes.get('/detect', detectFramework);
