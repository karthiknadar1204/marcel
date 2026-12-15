import { Hono } from 'hono';
import { auth } from './auth';
import { githubRoutes } from './github';
import { projectRoutes } from './projects';
import { sourceRoutes } from './source-routes';

const app = new Hono();

app.get('/', c => c.text('Hello Hono!'));
app.get('/health', c => c.json({ status: 'ok' }));
app.route('/api/github/source', sourceRoutes);
app.route('/api/github', githubRoutes);
app.route('/api/projects', projectRoutes);
app.on(['GET', 'POST'], '/api/auth/*', c => auth.handler(c.req.raw));

export default app;
