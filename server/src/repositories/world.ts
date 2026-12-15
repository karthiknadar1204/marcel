import { and, asc, eq, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import { db, previewDb, type Transaction } from '../config/db';
import { previewUrl } from '../config/preview';
import { ServiceError } from '../errors/service-error';
import { domains, productionRoutes, projects, worldEvents, worldPlayers, worldStudios } from '../models';
import type { PlayerState, StudioCreate, StudioDesign } from '../validators/world';
import { activePrimary } from './production';

const slotLock = sql`select pg_advisory_xact_lock(hashtext('marcel.world.slot'))`;
const owned = (ownerId: string, slug: string) => and(eq(worldStudios.ownerId, ownerId), eq(worldStudios.slug, slug));
const live = (userId: string) => and(eq(projects.userId, userId), isNotNull(productionRoutes.currentId));
const missingStudio = () => new ServiceError(404, 'Studio not found.');

export function siteUrl(custom: string | null, host: string | null) {
  if (custom) return 'https://' + custom;
  if (!host) return null;
  const url = previewUrl(host);
  return url.startsWith('https://') ? url : null;
}

export function listStudios(slug?: string) {
  return previewDb.select({
    slug: worldStudios.slug, slot: worldStudios.slot, name: worldStudios.name, description: worldStudios.description,
    category: worldStudios.category, color: worldStudios.color, externalUrl: worldStudios.url, furniture: worldStudios.furniture,
    host: productionRoutes.host, custom: domains.hostname, projectId: worldStudios.projectId, ownerId: worldStudios.ownerId,
    banner: sql<boolean>`${worldStudios.banner} is not null`, updatedAt: worldStudios.updatedAt,
    token: worldStudios.token, verifiedAt: worldStudios.verifiedAt, visits: worldStudios.visits, clicks: worldStudios.clicks,
  }).from(worldStudios)
    .leftJoin(productionRoutes, eq(worldStudios.projectId, productionRoutes.projectId))
    .leftJoin(domains, activePrimary(productionRoutes.projectId))
    .where(and(
      or(isNull(worldStudios.projectId), isNotNull(productionRoutes.currentId)),
      slug ? eq(worldStudios.slug, slug) : undefined,
    )).orderBy(asc(worldStudios.slot));
}

export async function ownedProjects(userId: string) {
  return previewDb.select({
    id: projects.id, name: projects.name, host: productionRoutes.host, custom: domains.hostname,
  }).from(projects)
    .innerJoin(productionRoutes, eq(productionRoutes.projectId, projects.id))
    .leftJoin(domains, activePrimary(productionRoutes.projectId))
    .where(live(userId)).orderBy(asc(projects.name));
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

async function checkExternalDomain(url: string) {
  const host = studioDomain(url);
  const aliases = [host, 'www.' + host];
  const reserved = [...aliases, ...aliases.map(name => name.replace(/^[^.]+/, '*'))];
  const [custom, production] = await previewDb.batch([
    previewDb.select({ id: domains.id }).from(domains)
      .where(and(isNotNull(domains.verifiedAt), inArray(domains.hostname, reserved))).limit(1),
    previewDb.select({ id: productionRoutes.projectId }).from(productionRoutes)
      .where(inArray(productionRoutes.host, aliases)).limit(1),
  ]);
  if (custom.length || production.length) {
    throw new ServiceError(409, 'This domain belongs to a Marcel project. Add it from the project list.');
  }
}

const firstFreeSlot = sql<number>`(
  select case when not exists (select 1 from world_studios where slot = 0) then 0 else (
    select occupied.slot + 1 from world_studios occupied
    where not exists (select 1 from world_studios s where s.slot = occupied.slot + 1)
    order by occupied.slot limit 1
  ) end
)`;

export async function insertStudio(ownerId: string, slug: string, input: StudioCreate) {
  const values = { ...input, ownerId, slug, slot: input.slot ?? firstFreeSlot, banner: input.banner || null };
  if ('url' in input) {
    await checkExternalDomain(input.url);
    await previewDb.batch([previewDb.execute(slotLock), previewDb.insert(worldStudios).values(values)]);
    return;
  }
  await db.transaction(async tx => {
    const [project] = await tx.select({ host: productionRoutes.host, custom: domains.hostname })
      .from(projects).innerJoin(productionRoutes, eq(productionRoutes.projectId, projects.id))
      .leftJoin(domains, activePrimary(productionRoutes.projectId))
      .where(and(live(ownerId), eq(projects.id, input.projectId))).for('share', { of: projects });
    const url = project && siteUrl(project.custom, project.host);
    if (!url) throw new ServiceError(404, 'Select one of your live production projects.');
    await tx.execute(slotLock);
    const host = sql`coalesce(split_part(${worldStudios.url}, '/', 3), ${domains.hostname}, ${productionRoutes.host})`;
    const [duplicate] = await tx.select({ slug: worldStudios.slug }).from(worldStudios)
      .leftJoin(productionRoutes, eq(productionRoutes.projectId, worldStudios.projectId))
      .leftJoin(domains, activePrimary(productionRoutes.projectId))
      .where(eq(sql`regexp_replace(lower(rtrim(${host}, '.')), '^www[.]', '')`, studioDomain(url)))
      .limit(1);
    if (duplicate) throw new ServiceError(409, 'This domain already has a studio.');
    await tx.insert(worldStudios).values(values);
  });
}

export async function editStudio(ownerId: string, slug: string, design: StudioDesign) {
  const { banner, ...details } = design;
  const update = (connection: Transaction | typeof previewDb) => connection.update(worldStudios).set({
    ...details, ...(banner !== undefined && { banner: banner || null }), updatedAt: new Date(),
  }).where(owned(ownerId, slug)).returning({ slug: worldStudios.slug });
  const [row] = design.slot === undefined ? await update(previewDb) : await db.transaction(async tx => {
    await tx.execute(slotLock);
    return update(tx);
  });
  if (!row) throw missingStudio();
}

export async function removeStudio(ownerId: string, slug: string) {
  const [row] = await previewDb.delete(worldStudios).where(owned(ownerId, slug)).returning({ slug: worldStudios.slug });
  if (!row) throw missingStudio();
}

export async function verificationRecord(ownerId: string, slug: string) {
  const [row] = await previewDb.select({ token: worldStudios.token, url: worldStudios.url })
    .from(worldStudios).where(owned(ownerId, slug));
  if (!row) throw missingStudio();
  if (!row.url) throw new ServiceError(409, 'Marcel productions are already verified.');
  return { token: row.token, hostname: new URL(row.url).hostname };
}

export async function markVerified(ownerId: string, slug: string, token: string) {
  const [row] = await previewDb.update(worldStudios).set({ verifiedAt: new Date() })
    .where(and(owned(ownerId, slug), eq(worldStudios.token, token))).returning({ slug: worldStudios.slug });
  if (!row) throw missingStudio();
}

export async function getBanner(slug: string) {
  const [row] = await previewDb.select({ banner: worldStudios.banner }).from(worldStudios)
    .where(eq(worldStudios.slug, slug));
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
