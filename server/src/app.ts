import { Hono } from 'hono';
import { auth } from './config/auth';
import { githubRoutes } from './github';
import { projectRoutes } from './projects';
import { servePreview } from './middleware/preview';
import { sourceRoutes } from './source-routes';

const app = new Hono();

app.use('*', servePreview);
app.get('/', c => c.text('Hello Hono!'));
app.route('/api/github/source', sourceRoutes);
app.route('/api/github', githubRoutes);
app.route('/api/projects', projectRoutes);
app.on(['GET', 'POST'], '/api/auth/*', c => auth.handler(c.req.raw));

export default app;
