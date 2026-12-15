import { request } from 'node:http';
import { connect } from 'node:net';
import { pipeline } from 'node:stream/promises';
import { setTimeout as sleep } from 'node:timers/promises';

const host = '127.0.0.1';
const port = 8080;
Object.assign(process.env, JSON.parse(process.env.MARCEL_ENV), {
  HOSTNAME: host, PORT: String(port), NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1',
});
delete process.env.MARCEL_ENV;
await import('./server.js');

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
export const handler = awslambda.streamifyResponse(async (event, stream) => {
  const method = event.requestContext.http.method;
  const headers = { ...event.headers };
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
  const output = awslambda.HttpResponseStream.from(stream, { statusCode, headers: out, cookies });
  await pipeline(response, output);
  console.info(method, statusCode, process.env.MARCEL_DEPLOYMENT);
});
