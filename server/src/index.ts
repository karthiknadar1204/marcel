import { Hono } from 'hono';
import { auth } from './auth';

const app = new Hono();

app.get('/', c => c.text('Hello Hono!'));
app.on(['GET', 'POST'], '/api/auth/*', c => auth.handler(c.req.raw));

export default {
  port: 3004,
  fetch: app.fetch,
};
