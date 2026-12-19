import { expect, test } from 'bun:test';
import { eq, inArray, sql } from 'drizzle-orm';
import app from '../src/app';
import { db } from '../src/config/db';
import { worldDesigns, worldStudios, worldWeeks } from '../src/models';
import { capacity, place, weekDuration, weekStart } from '../src/services/world-competition';
import { categories } from '../src/validators/world';

test('weeks start on Monday UTC and do not shift over a year boundary', () => {
  expect(weekStart(new Date('2027-01-03T23:59:59.999Z')).toISOString()).toBe('2026-12-28T00:00:00.000Z');
  expect(weekStart(new Date('2027-01-04T00:00:00Z')).toISOString()).toBe('2027-01-04T00:00:00.000Z');
});

test('all categories start in their own neighbourhood and can overflow to every vacancy', () => {
  expect(capacity).toBe(100);
  for (const [index, category] of categories.entries()) {
    const used = new Set<number>();
    for (let i = 0; i < capacity; i++) expect(place(used, category)).toBe((index * 20 + i) % capacity);
    expect(place(used, category)).toBeNull();
    used.delete(0);
    expect(place(used, category)).toBe(0);
  }
});

const base = '/api/world';

async function guest() {
  const response = await app.request(base);
  expect(response.status).toBe(200);
  const cookie = response.headers.get('set-cookie')!.split(';')[0];
  const headers = { cookie, 'content-type': 'application/json' };
  const request = (method: string, suffix: string, payload: unknown) => app.request(base + '/studios' + suffix, {
    headers, method, body: JSON.stringify(payload),
  });
  return {
    request,
    view: async () => (await app.request(base, { headers })).json(),
    vote: (slug: string, startsAt: string) => request('POST', '/' + slug + '/vote', { startsAt }),
    submit: async (name: string) => {
      const result = await request('POST', '', {
        name, url: 'https://' + name + '.example.com', description: 'QA', color: '#554477', category: 'ai',
        guide: { maker: 'Studio QA', lookingFor: 'Beta readers', tags: ['writer'] },
        furniture: [{ kind: 'desk', x: 1, z: 1, turn: 2 }],
      });
      expect(result.status).toBe(201);
      return (await result.json()).studio;
    },
  };
}

test.skipIf(!process.env.TEST_BRANCH || process.env.WORLD_WEEKLY_TEST !== '1')(
  'guest queue, withdrawals, concurrent votes, Monday archive and resubmission work together in an empty test database',
  async () => {
    const [current] = await db.select({ id: sql<string>`current_setting('neon.branch_id')` }).from(sql`(select 1) active`);
    expect(process.env.TEST_BRANCH).toBe(current.id);
    expect(await db.select().from(worldStudios).limit(1)).toHaveLength(0);
    expect(await db.select().from(worldDesigns).limit(1)).toHaveLength(0);
    expect(await db.select().from(worldWeeks).where(sql`${worldWeeks.standings} is not null`).limit(1)).toHaveLength(0);
    const [player, visitor] = await Promise.all([guest(), guest()]);
    const { week: { startsAt } } = await player.view();
    const previous = new Date(new Date(startsAt).getTime() - weekDuration);
    const fixtures = Array.from({ length: 99 }, (_, slot) => ({
      slug: 'fixture-' + slot, name: 'Demo ' + slot, slot, guestKey: crypto.randomUUID(),
      description: '', color: '#551144', category: categories[Math.floor(slot / 20)],
      url: 'https://demo-' + slot + '.example.org',
    }));
    const slugs = fixtures.map(row => row.slug);
    try {
      await db.insert(worldStudios).values(fixtures);
      const last = await player.submit('last');
      slugs.push(last.slug);
      expect(last).toMatchObject({ slot: 99, status: 'active', mine: true });
      const first = await player.submit('first');
      slugs.push(first.slug);
      const second = await player.submit('second');
      slugs.push(second.slug);
      expect(first).toMatchObject({ status: 'queued', queuePosition: 1 });
      expect(second).toMatchObject({ status: 'queued', queuePosition: 2 });
      expect((await visitor.view()).mine).toHaveLength(0);
      expect((await player.vote(first.slug, startsAt)).status).toBe(409);
      expect((await visitor.request('DELETE', '/' + last.slug, {})).status).toBe(404);
      expect((await player.request('DELETE', '/' + last.slug, {})).status).toBe(200);
      const after = await player.view();
      expect(after.studios).toContainEqual(expect.objectContaining({ slug: first.slug, slot: 99 }));
      expect(after.mine[0]).toMatchObject({ slug: second.slug, queuePosition: 1 });
      expect((await player.vote(first.slug, previous.toISOString())).status).toBe(409);
      const votes = await Promise.all([player.vote(first.slug, startsAt), player.vote(first.slug, startsAt),
        visitor.vote(first.slug, startsAt)]);
      expect(votes.map(response => response.status)).toEqual([200, 200, 200]);
      await db.update(worldWeeks).set({ startsAt: previous }).where(eq(worldWeeks.startsAt, new Date(startsAt)));
      for (const result of await Promise.all([player.view(), visitor.view()])) {
        expect(result.history).toHaveLength(1);
        expect(result.history[0].standings).toHaveLength(100);
        expect(result.history[0].standings[0]).toMatchObject({ slug: first.slug, votes: 2, rank: 1 });
        expect(result.studios).toHaveLength(1);
        expect(result.studios[0]).toMatchObject({ slug: second.slug, votes: 0, slot: 20 });
      }
      const restore = '/' + first.slug + '/resubmit';
      expect((await visitor.request('POST', restore, {})).status).toBe(404);
      const restored = await player.request('POST', restore, {});
      expect(restored.status).toBe(200);
      expect((await restored.json()).studio).toMatchObject({ slug: first.slug, guide: first.guide, furniture: first.furniture, voted: false, votes: 0 });
      expect((await player.vote(first.slug, startsAt)).status).toBe(200);
      expect((await visitor.view()).history[0].standings[0].votes).toBe(2);
    } finally {
      await db.delete(worldStudios).where(inArray(worldStudios.slug, slugs));
      await db.delete(worldDesigns).where(inArray(worldDesigns.slug, slugs));
      await db.delete(worldWeeks).where(eq(worldWeeks.startsAt, previous));
    }
  }, 90000,
);
