import { Hono } from 'hono';
import { auth } from './auth';
import { githubRoutes } from './github';

const app = new Hono();

app.get('/', c => c.text('Hello Hono!'));
app.route('/api/github', githubRoutes);
app.on(['GET', 'POST'], '/api/auth/*', c => auth.handler(c.req.raw));

export default {
  port: 3004,
  fetch: app.fetch,
};
