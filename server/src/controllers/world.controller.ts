import type { Handler } from 'hono';
import type { SessionEnv } from '../middleware/session';
import { getBanner } from '../repositories/world';
import * as world from '../services/world';
import { playerUpdate, studioCreate, studioEvent, studioPatch } from '../validators/world';

type StudioHandler = Handler<SessionEnv, '/studios/:slug'>;

export const getWorld: Handler<SessionEnv> = async c => c.json(await world.world(c.req.raw.headers));

export const updatePlayer: Handler<SessionEnv> = async c => {
  const data = playerUpdate.safeParse(await c.req.json().catch(() => null));
  if (!data.success) return c.json({ error: 'Check your avatar, game position and saved projects.' }, 400);
  const savedAt = await world.savePlayer(c.get('userId'), data.data);
  return c.json({ ok: true, savedAt });
};

export const addStudio: Handler<SessionEnv> = async c => {
  const data = studioCreate.safeParse(await c.req.json().catch(() => null));
  if (!data.success) return c.json({ error: 'Check your studio details and enter a public HTTPS link or select a live project.' }, 400);
  return c.json(await world.addStudio(c.get('userId'), data.data), 201);
};

export const editStudio: StudioHandler = async c => {
  const data = studioPatch.safeParse(await c.req.json().catch(() => null));
  if (!data.success) return c.json({ error: 'Check your studio details, banner and room layout.' }, 400);
  return c.json(await world.editStudio(c.get('userId'), c.req.param('slug'), data.data));
};

export const verifyStudio: StudioHandler = async c => c.json(
  await world.verifyStudio(c.get('userId'), c.req.param('slug')),
);

export const removeStudio: StudioHandler = async c => {
  await world.deleteStudio(c.get('userId'), c.req.param('slug'));
  return c.json({ ok: true });
};

export const studioBanner: StudioHandler = async c => {
  const image = await getBanner(c.req.param('slug'));
  const [header, content] = image.split(',');
  c.header('Content-Type', header.startsWith('data:image/png;') ? 'image/png' : 'image/jpeg');
  c.header('Cache-Control', 'public, max-age=300');
  c.header('X-Content-Type-Options', 'nosniff');
  return c.body(Buffer.from(content, 'base64'));
};

export const recordEvent: StudioHandler = async c => {
  const data = studioEvent.safeParse(await c.req.json().catch(() => null));
  if (!data.success) return c.json({ error: 'Invalid visitor event.' }, 400);
  await world.recordEvent(c.req.param('slug'), data.data);
  return c.json({ ok: true });
};
