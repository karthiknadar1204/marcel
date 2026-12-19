import { expect, test } from 'bun:test';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { and, eq, sql } from 'drizzle-orm';
import app from '../src/app';
import { auth } from '../src/config/auth';
import { db } from '../src/config/db';
import { deployments, domains, productionRoutes, projects, worldEvents } from '../src/models';
import { worldSocket } from '../src/services/world-live';
import { pose, profile, studioCreate, studioPatch, type Furniture } from '../src/validators/world';
import { openPlayer } from './support/world-socket';

const path = '/api/world';
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/X2sAAAAASUVORK5CYII=';
const style = { guide: { maker: 'Night market team', lookingFor: 'Testers', tags: ['maps'] }, name: 'Night market', description: 'Demo', category: 'saas' as const, color: '#4284bb', banner: png };
const avatar = { companion: 'mint' as const, shareRecords: false, name: 'Eli', hair: '#6c3210', skin: '#8e6958', style: 'cap', color: '#ffa500', photo: png };
const position = { x: -12, y: 2, z: 5, yaw: 1.5, speed: 1, district: 0, mode: 'walk', emote: 'wave' } as const;
const progress = { boatBest: 88, wpm: 73, collected: [1, 5], best: 34.8, fish: 2, night: true, muted: false, tutorial: false };
const kinds = [
  'desk', 'sofa', 'plant', 'shelf', 'lamp', 'table', 'rug', 'chair',
  'bed', 'arcade', 'planter', 'screen', 'speaker', 'counter', 'bench', 'pedestal',
] as const;
const layout = kinds.map((kind, index) => ({
  kind, x: index % 8 - 4, z: 4.5 - Math.floor(index / 8) * 2, turn: index % 4,
}));

function request(headers: Headers, method: string, suffix: string, body: unknown) {
  return app.request(path + suffix, { method, headers, body: JSON.stringify(body) });
}

test('records accept only known metrics and studio guides reject private fields', async () => {
  expect((await app.request(path + '/records?metric=profile')).status).toBe(400);
  expect(studioPatch.safeParse({ guide: { email: 'unexpected' } }).success).toBeFalse();
  expect(studioPatch.safeParse({ guide: { tags: Array(6).fill('art') } }).success).toBeFalse();
  expect(studioPatch.safeParse({ guide: { maker: 'x'.repeat(49) } }).success).toBeFalse();
});

test('mutations require player identity, JSON and a trusted origin', async () => {
  const headers = new Headers({ 'content-type': 'application/json' });
  for (const [method, suffix] of [
    ['PUT', '/me'], ['POST', '/studios'], ['PATCH', '/studios/page'], ['DELETE', '/studios/page'],
  ]) {
    const response = await request(headers, method, suffix, {});
    expect(response.status).toBe(401);
    expect(response.headers.get('Cache-Control')).toContain('no-store');
  }
  headers.set('origin', 'https://unrelated.example');
  expect((await request(headers, 'POST', '/studios/page/event', {})).status).toBe(403);
  headers.delete('origin');
  headers.delete('content-type');
  expect((await request(headers, 'POST', '/studios/page/event', {})).status).toBe(415);
});

test('external projects require public HTTPS links, and avatar and banner uploads are bounded raster images', () => {
  for (const url of [
    'ftp://example.com', 'https://localhost', 'https://127.0.0.1', 'https://example.com:8443',
    'https://bad.example.com?token=something', 'https://me@example.com', 'https://example.com/#foo',
    'https://marcel.cloudfront.net', 'https://demo.on.aws',
  ]) expect(studioCreate.safeParse({ ...style, url }).success).toBeFalse();
  expect(studioCreate.parse({ ...style, url: 'https://EXAMPLE.com/demo/' })).toEqual({ ...style, url: 'https://example.com/demo' });
  expect(profile.parse(avatar)).toEqual(avatar);
  expect(profile.safeParse({ ...avatar, photo: 'data:image/png;base64,AAAA' }).success).toBeFalse();
  expect(profile.safeParse({ ...avatar, photo: png + 'A'.repeat(50_000) }).success).toBeFalse();
  expect(studioCreate.safeParse({ ...style, url: 'https://example.com', banner: 'data:image/svg+xml;base64,AAAA' }).success).toBeFalse();
});

test('gliding has separate height and speed limits, and requires an outdoor position', () => {
  const airborne = { ...position, mode: 'glide', y: 64, speed: 28 } as const;
  expect(pose.parse(airborne)).toEqual(airborne);
  expect(pose.safeParse({ ...airborne, room: '', y: 0, speed: 0 }).success).toBeTrue();
  for (const change of [{ y: -0.01 }, { y: 64.01 }, { speed: -0.01 }, { speed: 28.01 }, { room: 'studio', x: 0, y: 1 }]) {
    expect(pose.safeParse({ ...airborne, ...change }).success).toBeFalse();
  }
  for (const mode of ['walk', 'skate', 'car', 'boat']) {
    expect(pose.safeParse({ ...position, mode, y: -1, speed: -10 }).success).toBeTrue();
    expect(pose.safeParse({ ...position, mode, y: 5, speed: 30 }).success).toBeTrue();
    expect(pose.safeParse({ ...airborne, mode }).success).toBeFalse();
  }
});

test('outdoor jumps, flight and stunts respect each vehicle’s bounds', () => {
  const maximum = { ...position, x: 520, z: 520, speed: 48, pitch: -7, roll: 7, carColor: '#AABb12' };
  const limits = { walk: 16, skate: 16, car: 16, surf: 16, boat: 5, plane: 72, helicopter: 72 };
  for (const [mode, y] of Object.entries(limits)) {
    const high = { ...maximum, mode, y };
    expect(pose.safeParse(high).success).toBeTrue();
    expect(pose.safeParse({ ...high, y: y + 0.1 }).success).toBeFalse();
    const low = { ...high, x: -520, z: -520, speed: -10, y: -1, pitch: 7, roll: -7 };
    expect(pose.safeParse(low).success).toBeTrue();
    expect(pose.safeParse({ ...low, y: -1.1 }).success).toBeFalse();
  }
  for (const change of [
    { x: 520.1 }, { x: -520.1 }, { z: -520.1 }, { z: 520.1 }, { speed: 48.1 }, { speed: -10.1 },
    { carColor: '#abc' }, { carColor: '#12345G' }, { carColor: 'green' },
    { pitch: -7.1 }, { pitch: 7.1 }, { roll: -7.1 }, { roll: 7.1 },
  ]) expect(pose.safeParse({ ...maximum, ...change }).success).toBeFalse();
  const inside = { ...position, room: 'lounge', x: 2 };
  for (const mode of ['glide', 'plane', 'helicopter', 'surf']) {
    expect(pose.safeParse({ ...inside, mode }).success).toBeFalse();
  }
  expect(pose.safeParse({ ...inside, speed: 31 }).success).toBeFalse();
  expect(pose.safeParse({ ...inside, y: 6 }).success).toBeFalse();
});

test('studio placement is automatic and requires one of five supported neighbourhoods', () => {
  const studio = { ...style, url: 'https://example.com' };
  for (const category of ['saas', 'ai', 'games', 'creative', 'opensource']) {
    expect(studioCreate.safeParse({ ...studio, category }).success).toBeTrue();
  }
  for (const slot of [0, 31, 99, 100, -1, 1.5, null, '1']) {
    expect(studioCreate.safeParse({ ...studio, slot }).success).toBeFalse();
    expect(studioPatch.safeParse({ slot }).success).toBeFalse();
  }
  expect(studioCreate.safeParse({ ...studio, category: 'unknown' }).success).toBeFalse();
});

const poster: Furniture = { kind: 'poster', x: 1.5, z: -2, turn: 3, color: '#aba45f', scale: 0.7, image: png };

test('custom art is bounded, restricted to display surfaces and validated for both saves and new studios', () => {
  const furniture: Furniture[] = [poster, { ...poster, kind: 'rug' }, { ...poster, kind: 'desk' }];
  const design = { ...style, url: 'https://example.com/gallery', furniture };
  expect(studioPatch.parse({ furniture }).furniture).toEqual(furniture);
  expect(studioCreate.parse(design)).toEqual(design);
  expect(studioPatch.safeParse({ furniture: [...furniture, poster] }).success).toBeFalse();
  for (const change of [
    { scale: 1.6 }, { scale: 0.49 }, { color: 'url(foo)' }, { image: '' }, { image: 'https://example.com' },
    { image: png.replace('png', 'jpeg') }, { image: 'data:image/jpeg;base64,AAAA' },
    { image: png + 'A'.repeat(21_000) }, { kind: 'lamp' },
  ]) {
    const bad = { furniture: [{ ...poster, ...change }] };
    expect(studioPatch.safeParse(bad).success).toBeFalse();
    expect(studioCreate.safeParse({ ...design, ...bad }).success).toBeFalse();
  }
});

test('studio interiors enforce allowed furniture, floor bounds and room slugs', () => {
  const full = { furniture: [...layout, ...layout.slice(0, 8)] };
  expect(studioPatch.parse(full)).toEqual(full);
  expect(studioPatch.safeParse({ furniture: [...full.furniture, layout[0]] }).success).toBeFalse();
  expect(studioPatch.safeParse({}).success).toBeFalse();
  expect(studioPatch.safeParse({ projectId: crypto.randomUUID() }).success).toBeFalse();
  for (const change of [
    { kind: 'boat' }, { x: 6.1 }, { x: -6.1 }, { z: 5.1 }, { z: -5.1 }, { turn: -1 }, { turn: 1.2 }, { turn: 4 }, { height: 1 },
  ]) expect(studioPatch.safeParse({ furniture: [{ ...layout[0], ...change }] }).success).toBeFalse();
  expect(pose.safeParse({ ...position, room: '' }).success).toBeTrue();
  expect(pose.safeParse({ ...position, room: 'demo' }).success).toBeFalse();
  const inside = { ...position, room: 'demo-3', x: -6, z: 5 };
  expect(pose.parse(inside)).toEqual(inside);
  expect(pose.safeParse({ ...inside, z: -5.1 }).success).toBeFalse();
  expect(pose.safeParse({ ...inside, room: 'demo/other' }).success).toBeFalse();
});

async function actors() {
  const [current] = await db.select({ id: sql<string>`current_setting('neon.branch_id')` }).from(sql`(select 1) active`);
  expect(process.env.TEST_BRANCH).toBe(current.id);
  const { test } = await betterAuth({ ...auth.options, plugins: [testUtils()] }).$context;
  const ids: string[] = [];
  const makeActor = async () => {
    const workspaceSlug = 'world-e2e-' + crypto.randomUUID().slice(0, 8);
    const user = await test.saveUser(test.createUser({ workspaceSlug, email: workspaceSlug + '@example.test' }));
    ids.push(user.id);
    const { headers } = await test.login({ userId: user.id });
    headers.set('Content-Type', 'application/json');
    return {
      id: user.id, workspaceSlug, headers,
      get: async () => (await app.request(path, { headers })).json(),
      send: (method: string, suffix: string, body: unknown) => request(headers, method, suffix, body),
    };
  };
  return {
    makeActor,
    async cleanup() { await Promise.all(ids.map(id => test.deleteUser(id))); },
  };
}

test.skipIf(!process.env.TEST_BRANCH)('sign-in persists player state and studio edits, with unique visits and scoped permissions without a DNS prerequisite', async () => {
  const { makeActor, cleanup } = await actors();
  try {
    const [owner, other] = await Promise.all([makeActor(), makeActor()]);
    const studio = { ...style, url: 'https://' + owner.workspaceSlug + '.example.com' };
    const result = await owner.send('POST', '/studios', studio);
    expect(result.status).toBe(201);
    const { studio: saved } = await result.json();
    expect(saved).toMatchObject({ guide: style.guide, name: studio.name, url: studio.url, verified: false, mine: true, hosted: false, furniture: null });
    expect(saved.ownership).toBeNull();
    const banner = await app.request(saved.banner);
    expect(banner.headers.get('Content-Type')).toBe('image/png');
    expect(Buffer.from(await banner.arrayBuffer()).toString('base64')).toBe(png.split(',')[1]);
    const base = '/studios/' + saved.slug;
    expect((await owner.send('PUT', '/me', { userId: owner.id, profile: avatar, pose: position, saved: [saved.slug], progress })).status).toBe(200);
    const updated = { ...position, x: 499, z: -321, mode: 'car', carColor: '#1188fa' };
    expect((await owner.send('PUT', '/me', { userId: owner.id, pose: updated })).status).toBe(200);
    expect((await owner.get()).me).toMatchObject({
      id: owner.id, workspaceSlug: owner.workspaceSlug, profile: avatar, pose: updated, saved: [saved.slug], progress,
    });
    expect((await other.get()).me).toMatchObject({ profile: null, pose: null, saved: [], progress: null, savedAt: 0 });
    const savedAt = Date.now();
    const full = { userId: owner.id, savedAt, profile: avatar, pose: position, saved: [], progress };
    expect((await other.send('PUT', '/me', full)).status).toBe(403);
    expect((await owner.send('PUT', '/me', { userId: owner.id, savedAt, pose: position })).status).toBe(400);
    expect(await (await owner.send('PUT', '/me', full)).json()).toEqual({ ok: true, savedAt });
    expect((await owner.send('PUT', '/me', { ...full, savedAt: savedAt - 50, pose: updated })).status).toBe(409);
    expect((await owner.get()).me).toMatchObject({ pose: position, saved: [], savedAt });
    const future = await owner.send('PUT', '/me', { ...full, savedAt: savedAt + 86400000 });
    expect((await future.json()).savedAt).toBeLessThanOrEqual(Date.now());
    expect((await owner.send('PUT', '/me', { ...full, savedAt: Date.now() })).status).toBe(200);
    expect((await other.send('POST', '/studios', studio)).status).toBe(409);
    expect((await other.send('PATCH', base, style)).status).toBe(404);
    expect((await other.send('PUT', base + '/verify', {})).status).toBe(404);
    expect((await other.send('DELETE', base, {})).status).toBe(404);

    const visitor = crypto.randomUUID();
    const headers = new Headers({ 'content-type': 'application/json' });
    const events = await Promise.all(['visit', 'visit', 'report', 'report', 'click', 'click'].map(kind =>
      request(headers, 'POST', base + '/event', { visitor, kind })));
    expect(events.map(e => e.status)).toEqual([200, 200, 200, 200, 200, 200]);
    const reports = await db.select().from(worldEvents).where(and(eq(worldEvents.slug, saved.slug), eq(worldEvents.kind, 'report')));
    expect(reports).toHaveLength(1);
    expect(reports[0].visitor).not.toBe(visitor);

    const { banner: _, ...fields } = style;
    const edit = await owner.send('PATCH', base, { ...fields, name: 'Mira' });
    expect(edit.status).toBe(200);
    const guest = await app.request(path);
    expect(guest.headers.get('Cache-Control')).toContain('no-store');
    const directory = await guest.json();
    expect(directory.me).toBeNull();
    expect(directory.studios).toContainEqual(expect.objectContaining({
      name: 'Mira', slug: saved.slug, slot: saved.slot, visits: 1, clicks: 2, ownership: null, mine: false,
    }));
    expect(JSON.stringify(directory)).not.toContain(owner.id);
    expect(JSON.stringify(directory)).not.toContain('guestKey');
    expect((await owner.send('DELETE', base, {})).status).toBe(200);
    expect((await app.request(saved.banner)).status).toBe(404);
    expect(await db.select().from(worldEvents).where(eq(worldEvents.slug, saved.slug))).toHaveLength(0);
    const next = await owner.send('POST', '/studios', studio);
    const { studio: replacement } = await next.json();
    expect(replacement.slot).toBe(saved.slot);
    expect(replacement.slug).not.toBe(saved.slug);
  } finally {
    await cleanup();
  }
}, 90000);

test.skipIf(!process.env.TEST_BRANCH)('each domain has one slot, and all rooms see each committed change', async () => {
  const { makeActor, cleanup } = await actors();
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: app.fetch, websocket: worldSocket });
  const base = 'ws://127.0.0.1:' + server.port + '/api/world/live';
  const locations = [{ district: 0 }, { district: 101 }, { district: 99, room: 'other-studio' }];
  const peers = locations.map(p => openPlayer(base, p.district, p.room));
  const checkBroadcast = (changed: boolean) => Promise.all(peers.map(async peer => {
    peer.send({ type: 'ping' });
    if (changed) expect(await peer.next()).toEqual({ type: 'refresh' });
    expect(await peer.next()).toEqual({ type: 'pong' });
  }));
  try {
    await Promise.all(peers.map(async (peer, i) => {
      expect((await peer.next()).type).toBe('welcome');
      peer.send({ type: 'join', profile: avatar, pose: { ...position, ...locations[i], x: 0 } });
    }));
    const builders = await Promise.all([makeActor(), makeActor()]);
    const plans = builders.map(actor => ({ ...style, url: 'https://' + actor.workspaceSlug + '.example.com' }));
    const attempts = await Promise.all(builders.map((actor, i) => actor.send('POST', '/studios', {
      ...plans[0], url: i ? plans[0].url.replace('https://', 'https://WWW.') + '/docs' : plans[0].url,
    })));
    expect(attempts.map(r => r.status).sort()).toEqual([201, 409]);
    const winner = attempts.findIndex(r => r.status === 201);
    const other = 1 - winner;
    const { studio: first } = await attempts[winner].json();
    expect(first.slot).toBeLessThan(20);
    expect((await attempts[other].json()).error).toContain('domain');
    await checkBroadcast(true);

    const path = '/studios/' + first.slug;
    expect((await builders[other].send('PATCH', path, { name: 'Taken' })).status).toBe(404);
    await checkBroadcast(false);
    const second = await builders[other].send('POST', '/studios', { ...plans[1], category: 'games' });
    expect(second.status).toBe(201);
    const { studio: next } = await second.json();
    expect(next.slot).toBeGreaterThanOrEqual(60);
    expect(next.slot).toBeLessThan(80);
    await checkBroadcast(true);

    const owner = builders[winner];
    expect((await owner.send('PATCH', path, { category: 'creative' })).status).toBe(409);
    await checkBroadcast(false);
    const renamed = await owner.send('PATCH', path, { name: 'Updated' });
    expect((await renamed.json()).studio).toMatchObject({ name: 'Updated', slot: first.slot });
    await checkBroadcast(true);

    const { week } = await owner.get();
    const ballot = () => builders[other].send('POST', path + '/vote', { startsAt: week.startsAt });
    const votes = await Promise.all([ballot(), ballot(), ballot()]);
    for (const response of votes) {
      expect(response.status).toBe(200);
      expect((await response.json()).studio).toMatchObject({ voted: true, votes: 1, rank: 1 });
    }
    await checkBroadcast(true);
    expect((await owner.get()).studios).toContainEqual(expect.objectContaining({ slug: first.slug, voted: false, votes: 1 }));
    await ballot();
    await checkBroadcast(false);

    expect((await owner.send('DELETE', path, {})).status).toBe(200);
    await checkBroadcast(true);
  } finally {
    for (const peer of peers) peer.socket.close();
    server.stop(true);
    await cleanup();
  }
}, 60000);

test.skipIf(!process.env.TEST_BRANCH)('glide state survives a reload and stale tabs cannot save to another account', async () => {
  const { makeActor, cleanup } = await actors();
  try {
    const [player, other] = await Promise.all([makeActor(), makeActor()]);
    const airborne = { ...position, mode: 'glide', y: 55.25, speed: 18.1 };
    const full = { userId: player.id, savedAt: Date.now(), profile: avatar, pose: airborne, saved: [], progress };
    expect((await player.send('PUT', '/me', full)).status).toBe(200);
    expect((await other.send('PUT', '/me', { userId: other.id, pose: position })).status).toBe(200);
    expect((await other.send('PUT', '/me', full)).status).toBe(403);
    expect((await other.send('PUT', '/me', { userId: player.id, pose: airborne })).status).toBe(403);
    expect((await other.send('PUT', '/me', { pose: airborne })).status).toBe(400);
    expect((await other.get()).me.pose).toEqual(position);
    expect((await player.get()).me.pose).toEqual(airborne);
  } finally {
    await cleanup();
  }
}, 60000);

test.skipIf(!process.env.TEST_BRANCH)('existing saves can add flight and stunt records without losing progress', async () => {
  const { makeActor, cleanup } = await actors();
  try {
    const player = await makeActor();
    const previous = { userId: player.id, profile: avatar, pose: position, saved: [], progress, savedAt: Date.now() };
    expect((await player.send('PUT', '/me', previous)).status).toBe(200);
    expect((await player.get()).me.progress).toEqual(progress);
    const records = { ...progress, flightBest: 23.791, stuntBest: 530 };
    const flight = { ...position, mode: 'plane', x: 231, y: 62.1, pitch: -0.71, roll: 5.9, speed: 47 };
    const next = { ...previous, pose: flight, savedAt: Date.now(), progress: records };
    expect((await player.send('PUT', '/me', next)).status).toBe(200);
    for (const invalid of [{ flightBest: -0.1 }, { stuntBest: 10.1 }, { stuntBest: -1 }]) {
      const response = await player.send('PUT', '/me', { ...next, progress: { ...records, ...invalid } });
      expect(response.status).toBe(400);
    }
    const restored = (await player.get()).me;
    expect(restored.pose).toEqual(flight);
    expect(restored.progress).toEqual(records);
    const board = async () => (await (await app.request(path + '/records?metric=boatBest')).json()).records;
    const entry = { name: player.workspaceSlug.slice(0, 23), value: progress.boatBest };
    expect(await board()).not.toContainEqual(entry);
    const optIn = { ...avatar, name: entry.name, shareRecords: true };
    expect((await player.send('PUT', '/me', { userId: player.id, profile: optIn })).status).toBe(200);
    expect(await board()).toContainEqual(entry);
    expect((await player.send('PUT', '/me', { userId: player.id, profile: avatar })).status).toBe(200);
    expect(await board()).not.toContainEqual(entry);
  } finally {
    await cleanup();
  }
}, 60000);

test.skipIf(!process.env.TEST_BRANCH)('studio layout and indoor player position survive a reload, and only owners can edit', async () => {
  const { makeActor, cleanup } = await actors();
  try {
    const [owner, visitor] = await Promise.all([makeActor(), makeActor()]);
    const input = { ...style, url: 'https://' + owner.workspaceSlug + '.example.com', furniture: layout };
    const result = await owner.send('POST', '/studios', input);
    expect(result.status).toBe(201);
    const { studio } = await result.json();
    expect(studio.furniture).toEqual(layout);
    const base = '/studios/' + studio.slug;
    const inside = { ...position, x: 1.5, room: studio.slug };
    expect((await visitor.send('PATCH', base, { furniture: [] })).status).toBe(404);
    expect((await visitor.send('PUT', '/me', { userId: visitor.id, pose: inside })).status).toBe(200);
    expect((await owner.send('PATCH', base, { furniture: [{ ...layout[0], turn: 5 }] })).status).toBe(400);
    const furniture = [...layout.slice(1), poster];
    const rearranged = await owner.send('PATCH', base, { furniture });
    expect(rearranged.status).toBe(200);
    expect((await rearranged.json()).studio).toMatchObject({ name: style.name, furniture });
    expect((await owner.send('PATCH', base, { name: 'Reopened' })).status).toBe(200);
    const restored = await visitor.get();
    expect(restored.me.pose).toEqual(inside);
    const art = path + base + '/art/' + (furniture.length - 1);
    const visitorLayout = [...furniture.slice(0, -1), { ...poster, image: expect.stringContaining(art + '?v=') }];
    expect(restored.studios).toContainEqual(expect.objectContaining({
      slug: studio.slug, name: 'Reopened', furniture: visitorLayout,
    }));
    const image = await app.request(art);
    expect(image.headers.get('Content-Type')).toBe('image/png');
    expect(Buffer.from(await image.arrayBuffer()).toString('base64')).toBe(png.split(',')[1]);
    expect((await app.request(path + base + '/art/-1')).status).toBe(404);
    expect((await app.request(path + base + '/art/0')).status).toBe(404);
    for (const reset of [[], null]) {
      const updated = await owner.send('PATCH', base, { furniture: reset });
      expect(updated.status).toBe(200);
      expect((await updated.json()).studio.furniture).toEqual(reset);
      expect((await app.request(art)).status).toBe(404);
    }
  } finally {
    await cleanup();
  }
}, 60000);

test.skipIf(!process.env.TEST_BRANCH)('only the owner can opt in a live production route, with automatic primary domain updates', async () => {
  const { makeActor, cleanup } = await actors();
  try {
    const [owner, other] = await Promise.all([makeActor(), makeActor()]);
    const [project] = await db.insert(projects).values({
      name: owner.workspaceSlug, userId: owner.id, githubAccountId: '123', repositoryId: 1,
      repository: 'owner/repo', private: true, branch: 'main', root: '.',
    }).returning();
    const input = { ...style, projectId: project.id };
    expect((await owner.send('POST', '/studios', input)).status).toBe(404);
    const [deployment] = await db.insert(deployments).values({
      projectId: project.id, environment: 'production', trigger: 'manual', status: 'ready',
      repositoryId: 1, repository: project.repository, branch: 'main', root: '.', commitSha: 'a'.repeat(40),
      commitMessage: 'Private message', commitAuthor: 'Demo', commitDate: new Date(), framework: 'static',
      createdAt: new Date(), startedAt: new Date(), finishedAt: new Date(),
    }).returning();
    const host = owner.workspaceSlug + '.cloudfront.net';
    await db.insert(productionRoutes).values({ projectId: project.id, host, currentId: deployment.id });
    expect((await owner.get()).me.projects).toEqual([{ name: project.name, id: project.id, url: 'https://' + host }]);
    expect((await other.send('POST', '/studios', input)).status).toBe(404);
    const [first, second] = await Promise.all([
      owner.send('POST', '/studios', input), other.send('POST', '/studios', { ...style, url: 'https://' + other.workspaceSlug + '.example.com' }),
    ]);
    expect([first.status, second.status]).toEqual([201, 201]);
    const { studio: ours } = await first.json();
    const { studio: theirs } = await second.json();
    expect(ours.slot).not.toBe(theirs.slot);
    expect(ours).toMatchObject({ projectId: project.id, mine: true, verified: true, hosted: true, url: 'https://' + host });
    const hostname = other.workspaceSlug + '.example.com';
    await db.insert(domains).values({
      hostname, projectId: project.id, mode: 'self-hosted', primary: true, routing: true, verifiedAt: new Date(), tls: 'active',
    });
    const directory = await other.get();
    expect(directory.studios).toContainEqual(expect.objectContaining({ slug: ours.slug, slot: ours.slot, url: 'https://' + hostname, projectId: null }));
    expect(directory.studios.some((entry: { slug: string }) => entry.slug === theirs.slug)).toBeFalse();
    expect(directory.mine).toContainEqual(expect.objectContaining({ slug: theirs.slug, status: 'past', rank: null }));
    expect(JSON.stringify(directory)).not.toContain(project.id);
    expect(JSON.stringify(directory)).not.toContain(deployment.commitMessage);
    expect((await other.send('POST', '/studios', { ...style, url: 'https://' + hostname })).status).toBe(409);
    await db.update(productionRoutes).set({ currentId: null }).where(eq(productionRoutes.projectId, project.id));
    const withdrawn = await owner.get();
    expect(withdrawn.mine).toContainEqual(expect.objectContaining({ slug: ours.slug, status: 'past', rank: null }));
    expect(JSON.stringify(await other.get())).not.toContain(ours.slug);
    const resubmit = '/studios/' + ours.slug + '/resubmit';
    expect((await owner.send('POST', resubmit, {})).status).toBe(404);
    await db.update(productionRoutes).set({ currentId: deployment.id }).where(eq(productionRoutes.projectId, project.id));
    const reopened = await owner.send('POST', resubmit, {});
    expect(reopened.status).toBe(200);
    expect((await reopened.json()).studio).toMatchObject({ slug: ours.slug, status: 'active', url: 'https://' + hostname });
    await db.delete(projects).where(eq(projects.id, project.id));
    expect(JSON.stringify(await other.get())).not.toContain(ours.slug);
  } finally {
    await cleanup();
  }
}, 90000);
