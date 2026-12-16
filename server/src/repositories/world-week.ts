import { asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { db, type Transaction } from '../config/db';
import { ServiceError } from '../errors/service-error';
import { worldDesigns, worldStudios, worldWeeks, type Standing } from '../models';
import { capacity, categoryFor, place, weekDuration, weekStart } from '../services/world-competition';
import { currentWeek, listings, siteUrl, withdrawn, type StudioRow } from './world-directory';

const studios = worldStudios;
const lock = sql`select pg_advisory_xact_lock(hashtext('marcel.world.slot'))`;

function snapshot(row: StudioRow): Standing {
  const url = row.externalUrl ?? siteUrl(row.custom, row.host);
  if (!url || !row.rank) throw new ServiceError(409, 'Unable to archive an unavailable project.');
  const { slug, name, votes, color, category, rank, visits, clicks } = row;
  return { slug, name, url, color, category, rank, votes, visits, clicks };
}

async function preserve(tx: Transaction, entries: (typeof worldDesigns.$inferInsert)[]) {
  if (!entries.length) return;
  await tx.insert(worldDesigns).values(entries.map(entry => ({
    ...entry, banner: sql<string | null>`(select banner from world_studios where slug = ${entry.slug})`,
  })));
}

async function releaseUnavailable(tx: Transaction) {
  const unavailable = await withdrawn(tx);
  if (!unavailable.length) return;
  const entries = unavailable.map(({ ownerId, guestKey, projectId, externalUrl, submittedUrl, host, ...details }) => {
    const url = externalUrl ?? submittedUrl ?? siteUrl(null, host);
    if (!url) throw new ServiceError(409, 'Unable to retain an unavailable studio without a project URL.');
    return { slug: details.slug, ownerId, guestKey, projectId, design: { ...details, url, rank: null } };
  });
  await preserve(tx, entries);
  await tx.delete(studios).where(inArray(studios.slug, entries.map(entry => entry.slug)));
}

async function archive(tx: Transaction, startsAt: Date) {
  const rows = await listings(tx, null, null);
  const standings = rows.map(snapshot);
  const designs = rows.map(({ slug, ownerId, guestKey, projectId, furniture, description }, i) => ({
    slug, ownerId, guestKey, projectId, design: { ...standings[i], furniture, description },
  }));
  await preserve(tx, designs);
  standings.sort((a, b) => a.rank - b.rank);
  const winner = standings[0];
  await tx.update(worldWeeks).set({
    standings,
    banner: winner?.votes ? sql`(select banner from world_studios where slug = ${winner.slug})` : null,
  }).where(eq(worldWeeks.startsAt, startsAt));
  if (rows.length) await tx.delete(studios).where(inArray(studios.slug, rows.map(row => row.slug)));
}

async function promote(tx: Transaction) {
  const queue = await tx.select({ slug: studios.slug, category: studios.category }).from(studios)
    .where(isNull(studios.slot)).orderBy(asc(studios.createdAt), asc(studios.slug)).limit(capacity);
  if (!queue.length) return false;
  const occupied = new Set<number>();
  const moves = queue.map(item => sql`(${item.slug}, ${place(occupied, item.category)}::int, ${categoryFor(item.category)})`);
  await tx.execute(sql`
    update world_studios as s set slot = p.slot, category = p.category, updated_at = now()
    from (values ${sql.join(moves, sql`, `)}) as p(slug,slot,category)
    where s.slug = p.slug`);
  return true;
}

async function rotate(tx: Transaction, now: Date) {
  await releaseUnavailable(tx);
  const [latest] = await currentWeek(tx);
  if (!latest) {
    await tx.update(studios).set({ slot: null }).where(isNotNull(studios.slot));
    await promote(tx);
    await tx.insert(worldWeeks).values({ startsAt: now });
    return;
  }
  let start = latest.startsAt;
  while (start < now) {
    await archive(tx, start);
    const filled = await promote(tx);
    start = filled ? new Date(start.getTime() + weekDuration) : now;
    await tx.insert(worldWeeks).values({ startsAt: start });
  }
}

export function changeWeek<T>(apply: (tx: Transaction, startsAt: Date) => Promise<T>) {
  return db.transaction(async tx => {
    await tx.execute(lock);
    const now = weekStart(new Date());
    await rotate(tx, now);
    return apply(tx, now);
  });
}

export function openWeek() {
  return changeWeek(async (_tx, startsAt) => startsAt);
}
