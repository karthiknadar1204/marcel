import { cliRoutes } from './routes/cli.routes';
import { analyticsRoutes } from './routes/analytics.routes';
import { publicAnalytics } from './analytics/public';
import { Hono } from 'hono';
import { auth } from './config/auth';
import { githubRoutes } from './routes/github.routes';
import { projectRoutes } from './routes/project.routes';
import { servePreview } from './middleware/preview';
import { sourceRoutes } from './routes/source.routes';
import { worldRoutes } from './routes/world.routes';

const app = new Hono();

app.use('*', servePreview);
app.get('/', c => c.text('Hello Hono!'));
app.route('/api/world', worldRoutes);
app.route('/api/github/source', sourceRoutes);
app.route('/api/github', githubRoutes);
app.route('/api/v1/cli', cliRoutes);
app.route('/', publicAnalytics);
app.route('/api/projects/:projectId/analytics', analyticsRoutes);
app.route('/api/projects', projectRoutes);
app.on(['GET', 'POST'], '/api/auth/*', c => auth.handler(c.req.raw));

export default app;
