import { Hono } from 'hono';
import { installation, repositories, repositoryPage } from '../controllers/github.controller';
import { requireSession, type SessionEnv } from '../middleware/session';

export const githubRoutes = new Hono<SessionEnv>();

githubRoutes.use('*', requireSession('Sign in required'));
githubRoutes.get('/repositories', repositories);
githubRoutes.get('/repositories/:page', repositoryPage);
githubRoutes.get('/installation', installation);
