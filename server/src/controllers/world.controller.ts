import type { Context, Handler } from 'hono';
import type { WorldEnv } from '../middleware/world';
import { activityRecords, getArtwork, getBanner, getDesignBanner, getWinnerBanner } from '../repositories/world';
import * as world from '../services/world';
import { recordMetric, playerUpdate, studioCreate, studioEvent, studioPatch, studioVote } from '../validators/world';

type StudioHandler = Handler<WorldEnv, '/studios/:slug'>;

export const getWorld: Handler<WorldEnv> = async c => c.json(await world.world(c.get('member'), c.get('identity'), c.get('voter')));

export const getRecords: Handler<WorldEnv> = async c => {
  const metric = recordMetric.safeParse(c.req.query('metric'));
  if (!metric.success) return c.json({ error: 'Choose a supported activity.' }, 400);
  return c.json({ records: await activityRecords(metric.data) });
};

export const updatePlayer: Handler<WorldEnv> = async c => {
  const data = playerUpdate.safeParse(await c.req.json().catch(() => null));
  if (!data.success) return c.json({ error: 'Check your avatar, game position and saved projects.' }, 400);
  const savedAt = await world.savePlayer(c.get('userId'), data.data);
  return c.json({ ok: true, savedAt });
};

export const addStudio: Handler<WorldEnv> = async c => {
  const data = studioCreate.safeParse(await c.req.json().catch(() => null));
  if (!data.success) return c.json({ error: 'Check your studio details and enter a public HTTPS link or select a live project.' }, 400);
  return c.json(await world.addStudio(c.get('identity'), c.get('voter'), data.data), 201);
};

export const editStudio: StudioHandler = async c => {
  const data = studioPatch.safeParse(await c.req.json().catch(() => null));
  if (!data.success) return c.json({ error: 'Check your studio details, banner and room layout.' }, 400);
  return c.json(await world.editStudio(c.get('identity'), c.get('voter'), c.req.param('slug'), data.data));
};

export const upvoteStudio: StudioHandler = async c => {
  const data = studioVote.safeParse(await c.req.json().catch(() => null));
  if (!data.success) return c.json({ error: 'Include the current week to vote.' }, 400);
  return c.json(await world.upvoteStudio(c.get('identity'), c.get('voter'), c.req.param('slug'), data.data.startsAt));
};

export const resubmitStudio: StudioHandler = async c =>
  c.json(await world.resubmitStudio(c.get('identity'), c.get('voter'), c.req.param('slug')));

export const removeStudio: StudioHandler = async c => {
  await world.deleteStudio(c.get('identity'), c.req.param('slug'));
  return c.json({ ok: true });
};

export const studioArt: Handler<WorldEnv, '/studios/:slug/art/:index'> = async c => {
  const { slug, index } = c.req.param();
  if (!/^(?:[0-9]|1[0-9]|2[0-3])$/.test(index)) return c.notFound();
  return sendImage(c, await getArtwork(slug, Number(index)), false);
};

export const studioBanner: StudioHandler = async c => sendImage(c, await getBanner(c.req.param('slug')), false);

export const designBanner: Handler<WorldEnv, '/designs/:slug/banner'> = async c => {
  c.header('Vary', 'Cookie');
  return sendImage(c, await getDesignBanner(c.get('identity'), c.req.param('slug')), true);
};

export const winnerBanner: Handler<WorldEnv, '/weeks/:date/banner'> = async c => {
  const date = c.req.param('date');
  const start = new Date(date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(start.getTime())) return c.notFound();
  return sendImage(c, await getWinnerBanner(start), false);
};

function sendImage(c: Context<WorldEnv>, image: string, privateImage: boolean) {
  const [header, content] = image.split(',');
  c.header('Content-Type', header.startsWith('data:image/png;') ? 'image/png' : 'image/jpeg');
  if (!privateImage) c.header('Cache-Control', 'public, max-age=300');
  c.header('X-Content-Type-Options', 'nosniff');
  return c.body(Buffer.from(content, 'base64'));
}

export const recordEvent: StudioHandler = async c => {
  const data = studioEvent.safeParse(await c.req.json().catch(() => null));
  if (!data.success) return c.json({ error: 'Invalid visitor event.' }, 400);
  await world.recordEvent(c.req.param('slug'), data.data);
  return c.json({ ok: true });
};
