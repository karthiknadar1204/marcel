import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { Hono } from 'hono';
import { readFileSync } from 'node:fs';
import type { AppEnv } from '../analytics/env';

interface HttpEvent {
  rawPath: string;
  requestContext: { http: { method: string; sourceIp: string } };
  headers: Record<string, string>;
  body?: string;
  isBase64Encoded: boolean;
}

const tracker = readFileSync(new URL('./script.js', import.meta.url), 'utf8');
const cors = { 'access-control-allow-origin': '*' };
let collector: Hono<AppEnv> | undefined;

async function initialize() {
  const { Parameter } = await new SSMClient().send(new GetParameterCommand({
    Name: process.env.DATABASE_PARAMETER, WithDecryption: true,
  }));
  if (!Parameter?.Value) throw new Error('Missing analytics database');
  process.env.DATABASE_URL = Parameter.Value;
  const { handleEvent } = await import('../analytics/collect');
  collector = new Hono<AppEnv>().post('/api/event', handleEvent);
  collector.onError(() => new Response(null, { status: 500 }));
  return collector;
}

export async function handler(event: HttpEvent) {
  const { method, sourceIp } = event.requestContext.http;
  if (method === 'GET' && event.rawPath === '/js/script.js') {
    return { statusCode: 200, headers: { ...cors, 'content-type': 'application/javascript; charset=utf-8',
      'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' }, body: tracker };
  }
  if (method !== 'POST' || event.rawPath !== '/api/event') return { statusCode: 404 };
  const body = Buffer.from(event.body ?? '', event.isBase64Encoded ? 'base64' : 'utf8');
  if (body.length > 8192) return { statusCode: 413, headers: cors };
  const headers = new Headers({ 'user-agent': event.headers['user-agent'] ?? '', 'x-real-ip': sourceIp });
  const country = event.headers['cloudfront-viewer-country'];
  if (country && /^[A-Z]{2}$/.test(country)) headers.set('x-vercel-ip-country', country);
  const app = collector ?? await initialize();
  const response = await app.request('/api/event', { method, body, headers });
  return { statusCode: response.status, headers: { ...cors, 'cache-control': 'no-store',
    'content-type': response.headers.get('content-type') ?? 'text/plain' }, body: await response.text() };
}
