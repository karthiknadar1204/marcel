import { GetObjectCommand } from '@aws-sdk/client-s3';
import { eq } from 'drizzle-orm';
import type { MiddlewareHandler } from 'hono';
import { loadBuildStack } from './config/build-stack';
import { previewDb } from './config/db';
import { buildJobs, deployments } from './config/schema';
import { releasePrefix, storage } from './config/storage';
import { previewOrigin } from './preview-host';
import { assetType } from './release-files';

let bucket: Promise<string> | undefined;

function previewBucket() {
  const name = process.env.MARCEL_BUILD_STACK;
  if (!name) throw new Error('Build stack missing');
  bucket ??= loadBuildStack(name).then(stack => stack.Bucket).catch(error => {
    bucket = undefined;
    throw error;
  });
  return bucket;
}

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
  if (!/^[a-z0-9-]{1,26}-[0-9a-f-]{36}\./.test(url.hostname)) return c.notFound();
  if (!['GET', 'HEAD'].includes(c.req.method)) return c.text('Method not allowed', 405, { Allow: 'GET, HEAD' });
  const path = assetPath(url.pathname);
  const type = assetType(path);
  if (!type) return c.notFound();
  try {
    const [release] = await previewDb.select({
      id: deployments.id, status: deployments.status, token: buildJobs.leaseToken,
    }).from(deployments).innerJoin(buildJobs, eq(buildJobs.deploymentId, deployments.id))
      .where(eq(deployments.previewHost, url.host));
    if (!release) return c.notFound();
    const probing = release.status === 'publishing' && path === 'index.html' &&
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
        'Cache-Control': probing ? 'no-store' : 'public, max-age=0, must-revalidate',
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
