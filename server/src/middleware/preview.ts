import { GetObjectCommand } from '@aws-sdk/client-s3';
import { and, eq } from 'drizzle-orm';
import type { MiddlewareHandler } from 'hono';
import { previewDb } from '../config/db';
import { buildJobs, deployments, productionRoutes } from '../models';
import { previewBucket, releasePrefix, storage } from '../integrations/aws/storage';
import { previewOrigin } from '../config/preview';
import { assetType } from '../services/release-files';

function assetPath(pathname: string) {
  try {
    const path = decodeURIComponent(pathname.slice(1));
    return pathname.endsWith('/') ? path + 'index.html' : path;
  } catch {
    return '';
  }
}

export const servePreview: MiddlewareHandler = async (c, next) => {
  const url = new URL(c.req.url);
  if (!url.hostname.replace(/\.$/, '').endsWith('.' + previewOrigin.hostname)) return next();
  const production = /^[a-z0-9-]{1,26}-p[0-9a-f]{32}\./.test(url.hostname);
  if (!production && !/^[a-z0-9-]{1,26}-[0-9a-f-]{36}\./.test(url.hostname)) return c.notFound();
  if (!['GET', 'HEAD'].includes(c.req.method)) return c.text('Method not allowed', 405, { Allow: 'GET, HEAD' });
  const path = assetPath(url.pathname);
  const type = assetType(path);
  if (!type) return c.notFound();
  try {
    const [release] = production
      ? await previewDb.select({ id: deployments.id, status: deployments.status }).from(productionRoutes)
        .innerJoin(deployments, eq(productionRoutes.currentId, deployments.id))
        .where(and(eq(productionRoutes.host, url.host), eq(deployments.environment, 'production')))
      : await previewDb.select({
        id: deployments.id, status: deployments.status, token: buildJobs.leaseToken,
      }).from(deployments).innerJoin(buildJobs, eq(buildJobs.deploymentId, deployments.id))
        .where(eq(deployments.previewHost, url.host));
    if (!release) return c.notFound();
    const probing = 'token' in release && release.status === 'publishing' && path === 'index.html' &&
      release.token && release.token === c.req.header('X-Marcel-Probe');
    if (release.status !== 'ready' && !probing) return c.notFound();

    const object = await storage.send(new GetObjectCommand({
      Bucket: await previewBucket(), Key: releasePrefix(release.id) + path,
    }), { abortSignal: c.req.raw.signal });
    if (!object.Body) return c.notFound();
    return new Response(object.Body.transformToWebStream(), {
      headers: {
        'Content-Type': type,
        'Content-Length': String(object.ContentLength),
        'Cache-Control': production || probing ? 'no-store' : 'public, max-age=0, must-revalidate',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Cross-Origin-Opener-Policy': 'same-origin',
      },
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'NoSuchKey') return c.notFound();
    console.error('Preview unavailable', error instanceof Error ? error.name : 'unknown');
    return c.text('Preview temporarily unavailable', 503);
  }
};
