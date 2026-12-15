import tracer from './tracing.cjs';
import { observe } from './observe.mjs';
import { createRequire } from 'node:module';
import { connect } from 'node:net';
import { pipeline } from 'node:stream/promises';
import { setTimeout as sleep } from 'node:timers/promises';

const { request } = createRequire(import.meta.url)('node:http');
const host = '127.0.0.1';
const port = 8080;
Object.assign(process.env, JSON.parse(process.env.MARCEL_ENV), {
  HOSTNAME: host, PORT: String(port), NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1',
});
delete process.env.MARCEL_ENV;
import entry from './marcel-entry.json' with { type: 'json' };
await import('./' + entry.split('/').map(encodeURIComponent).join('/'));

async function waitForServer() {
  for (let attempt = 0; attempt < 100; attempt++) {
    const ready = await new Promise(resolve => {
      const socket = connect(port, host, () => { socket.end(); resolve(true); });
      socket.once('error', () => resolve(false));
    });
    if (ready) return;
    await sleep(50);
  }
  throw new Error('Next.js did not start.');
}
await waitForServer();

const excluded = ['connection', 'keep-alive', 'transfer-encoding', 'content-length', 'upgrade', 'trailer', 'te'];
export const handler = observe(async (event, respond) => {
  const method = event.requestContext.http.method;
  const headers = { ...event.headers };
  delete headers.traceparent;
  delete headers.tracestate;
  delete headers.baggage;
  for (const key of excluded) delete headers[key];
  if (event.cookies) headers.cookie = event.cookies.join('; ');
  headers['x-forwarded-proto'] = 'https';
  headers['x-forwarded-host'] = headers.host;
  const path = event.rawPath + (event.rawQueryString ? '?' + event.rawQueryString : '');
  const response = await new Promise((resolve, reject) => {
    const req = request({ host, port, method, path, headers }, resolve);
    req.once('error', reject);
    req.end(event.body ? Buffer.from(event.body, event.isBase64Encoded ? 'base64' : 'utf8') : undefined);
  });
  const { 'set-cookie': cookies, ...out } = response.headers;
  for (const key of excluded) delete out[key];
  const statusCode = response.statusCode;
  const output = respond(statusCode, out, cookies);
  await pipeline(response, output);
}, tracer);
