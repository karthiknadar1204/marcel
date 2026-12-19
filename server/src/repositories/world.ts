import { and, asc, desc, eq, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import { previewDb, type Transaction } from '../config/db';
import { ServiceError } from '../errors/service-error';
import { domains, productionRoutes, projects, worldEvents, worldPlayers, worldStudios, worldDesigns, worldWeeks } from '../models';
import type { RecordMetric, PlayerState, StudioCreate, StudioDesign } from '../validators/world';
import { activePrimary } from './production';
import { categoryFor, place, weekStart } from '../services/world-competition';
import { owns, reservedDomain, siteUrl, type Identity } from './world-directory';
import { changeWeek, fillVacancies } from './world-week';

const owned = (identity: Identity, slug: string) => and(owns(worldStudios, identity), eq(worldStudios.slug, slug));
const saved = (identity: Identity, slug: string) => and(owns(worldDesigns, identity), eq(worldDesigns.slug, slug));
const live = (userId: string) => and(eq(projects.userId, userId), isNotNull(productionRoutes.currentId));
const missingStudio = () => new ServiceError(404, 'Studio not found.');

export async function ownedProjects(userId: string) {
  return previewDb.select({
    id: projects.id, name: projects.name, host: productionRoutes.host, custom: domains.hostname,
  }).from(projects)
    .innerJoin(productionRoutes, eq(productionRoutes.projectId, projects.id))
    .leftJoin(domains, activePrimary(productionRoutes.projectId))
    .where(live(userId)).orderBy(asc(projects.name));
}

export function activityRecords(metric: RecordMetric) {
  const timed = ['best', 'flightBest', 'boatBest'].includes(metric);
  const value = sql<number>`(${worldPlayers.progress} ->> ${metric}::text)::float8`;
  return previewDb.select({
    name: sql<string>`${worldPlayers.profile} ->> 'name'`, value,
  }).from(worldPlayers).where(and(
    sql`${worldPlayers.profile} @> '{"shareRecords":true}'::jsonb`,
    sql`${value} > 0`,
  )).orderBy(timed ? asc(value) : desc(value), asc(worldPlayers.updatedAt)).limit(10);
}

export async function getPlayer(userId: string) {
  const [player] = await previewDb.select({
    profile: worldPlayers.profile, pose: worldPlayers.pose, progress: worldPlayers.progress, saved: worldPlayers.saved,
    updatedAt: worldPlayers.updatedAt,
  }).from(worldPlayers).where(eq(worldPlayers.userId, userId));
  return player;
}

export async function savePlayer(userId: string, state: Partial<PlayerState>, updatedAt: Date) {
  const [saved] = await previewDb.insert(worldPlayers).values({ ...state, userId, updatedAt })
    .onConflictDoUpdate({
      target: worldPlayers.userId,
      set: { ...state, updatedAt },
      setWhere: lte(worldPlayers.updatedAt, updatedAt),
    }).returning({ updatedAt: worldPlayers.updatedAt });
  if (!saved) throw new ServiceError(409, 'A newer game is already saved. Refresh to load it.');
  return saved.updatedAt.getTime();
}

export function studioDomain(url: string) {
  return new URL(url).hostname.replace(/^www[.]/, '').replace(/[.]$/, '');
}

async function checkExternalDomain(tx: Transaction, url: string) {
  const host = studioDomain(url);
  const [row] = await tx.select({ occupied: reservedDomain(sql<string>`${host}::text`) }).from(sql`(values (1)) v`);
  if (row.occupied) throw new ServiceError(409, 'This domain belongs to a Marcel project. Add it from the project list.');
}

async function checkHostedProject(tx: Transaction, ownerId: string | null, projectId: string) {
  if (!ownerId) throw new ServiceError(403, 'Sign in to add a Marcel project.');
  const [project] = await tx.select({ host: productionRoutes.host, custom: domains.hostname })
    .from(projects).innerJoin(productionRoutes, eq(productionRoutes.projectId, projects.id))
    .leftJoin(domains, activePrimary(productionRoutes.projectId))
    .where(and(live(ownerId), eq(projects.id, projectId))).for('share', { of: projects });
  const url = project && siteUrl(project.custom, project.host);
  if (!url) throw new ServiceError(404, 'Select one of your live production projects.');
  const host = sql`coalesce(split_part(${worldStudios.url}, '/', 3), ${domains.hostname}, ${productionRoutes.host})`;
  const [duplicate] = await tx.select({ slug: worldStudios.slug }).from(worldStudios)
    .leftJoin(productionRoutes, eq(worldStudios.projectId, productionRoutes.projectId))
    .leftJoin(domains, activePrimary(productionRoutes.projectId))
    .where(eq(sql`regexp_replace(lower(rtrim(${host}, '.')), '^www[.]', '')`, studioDomain(url)))
    .limit(1);
  if (duplicate) throw new ServiceError(409, 'This domain already has a studio.');
  return url;
}

async function publish(tx: Transaction, identity: Identity, slug: string, input: StudioCreate) {
  const submittedUrl = 'projectId' in input ? await checkHostedProject(tx, identity.ownerId, input.projectId) : null;
  if ('url' in input) await checkExternalDomain(tx, input.url);
  const slot = place(await fillVacancies(tx), input.category);
  await tx.insert(worldStudios).values({ ...input, ...identity, slug, slot, submittedUrl, banner: input.banner || null });
}

export function insertStudio(identity: Identity, slug: string, input: StudioCreate) {
  return changeWeek(tx => publish(tx, identity, slug, input));
}

export function resubmitStudio(identity: Identity, slug: string) {
  return changeWeek(async tx => {
    const [previous] = await tx.delete(worldDesigns).where(saved(identity, slug)).returning();
    if (!previous) throw missingStudio();
    const { name, description, category, color, url, guide, furniture } = previous.design;
    const source = previous.projectId ? { projectId: previous.projectId } : { url };
    await publish(tx, identity, slug, {
      ...source, name, description, category: categoryFor(category), color, guide, furniture, banner: previous.banner ?? '',
    });
  });
}

export function editStudio(identity: Identity, slug: string, design: StudioDesign) {
  const { banner, category, ...details } = design;
  return changeWeek(async tx => {
    const [row] = await tx.update(worldStudios).set({
      ...details, ...(banner !== undefined && { banner: banner || null }), updatedAt: new Date(),
    }).where(owned(identity, slug)).returning({ category: worldStudios.category });
    if (!row) throw missingStudio();
    if (category && row.category !== category) throw new ServiceError(409, 'Categories are fixed for this week.');
  });
}

export function removeStudio(identity: Identity, slug: string) {
  return changeWeek(async tx => {
    const [row] = await tx.delete(worldStudios).where(owned(identity, slug)).returning({ slot: worldStudios.slot });
    if (row) {
      if (row.slot !== null) await fillVacancies(tx);
      return;
    }
    const [past] = await tx.delete(worldDesigns).where(saved(identity, slug)).returning({ slug: worldDesigns.slug });
    if (!past) throw missingStudio();
  });
}

export async function vote(slug: string, voter: string, week: string) {
  const start = new Date(week).getTime();
  if (start !== weekStart(new Date()).getTime()) throw new ServiceError(409, 'A new week has started. Refresh the world.');
  const [, [current], added] = await previewDb.batch([
    previewDb.execute(sql`select pg_advisory_xact_lock_shared(hashtext('marcel.world.slot'))`),
    previewDb.select({ startsAt: worldWeeks.startsAt }).from(worldWeeks)
      .where(isNull(worldWeeks.standings)).limit(1),
    previewDb.execute(sql`
      with ballot as (
        insert into world_votes (slug, voter)
        select s.slug, ${voter} from world_studios s, world_weeks w
        where s.slug = ${slug} and s.slot is not null and w.standings is null
          and w.starts_at = ${week}::timestamptz
          and w.starts_at = date_trunc('week', statement_timestamp(), 'UTC')
        on conflict do nothing returning slug
      )
      update world_studios set votes = votes + 1, last_vote_at = clock_timestamp()
      where slug in (select slug from ballot) returning slug`),
  ]);
  if (current?.startsAt.getTime() !== start || start !== weekStart(new Date()).getTime()) {
    throw new ServiceError(409, 'A new week has started. Refresh the world.');
  }
  return added.rows.length > 0;
}

export async function getArtwork(slug: string, index: number) {
  const [row] = await previewDb.select({
    image: sql<string | null>`${worldStudios.furniture} -> ${index}::int ->> 'image'`,
  }).from(worldStudios).where(and(eq(worldStudios.slug, slug), isNotNull(worldStudios.slot)));
  if (!row?.image) throw missingStudio();
  return row.image;
}

export async function getBanner(slug: string) {
  const [row] = await previewDb.select({ banner: worldStudios.banner }).from(worldStudios)
    .where(and(eq(worldStudios.slug, slug), isNotNull(worldStudios.slot)));
  if (!row?.banner) throw missingStudio();
  return row.banner;
}

export async function getDesignBanner(identity: Identity, slug: string) {
  const [[queued], [past]] = await previewDb.batch([
    previewDb.select({ banner: worldStudios.banner }).from(worldStudios).where(owned(identity, slug)),
    previewDb.select({ banner: worldDesigns.banner }).from(worldDesigns).where(saved(identity, slug)),
  ]);
  const banner = queued?.banner ?? past?.banner;
  if (!banner) throw missingStudio();
  return banner;
}

export async function getWinnerBanner(startsAt: Date) {
  const [row] = await previewDb.select({ banner: worldWeeks.banner }).from(worldWeeks)
    .where(eq(worldWeeks.startsAt, startsAt));
  if (!row?.banner) throw missingStudio();
  return row.banner;
}

export async function recordClick(slug: string) {
  const [row] = await previewDb.update(worldStudios).set({ clicks: sql`${worldStudios.clicks} + 1` })
    .where(eq(worldStudios.slug, slug)).returning({ slug: worldStudios.slug });
  if (!row) throw missingStudio();
}

export async function recordUnique(slug: string, kind: 'visit' | 'report', visitor: string) {
  const insert = previewDb.insert(worldEvents).values({ slug, kind, visitor }).onConflictDoNothing();
  if (kind === 'report') {
    await insert;
    return;
  }
  const first = previewDb.$with('first_event').as(insert.returning({ slug: worldEvents.slug }));
  await previewDb.with(first).update(worldStudios).set({ visits: sql`${worldStudios.visits} + 1` })
    .where(eq(worldStudios.slug, first.slug)).from(first);
}
