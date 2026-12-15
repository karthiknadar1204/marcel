import { and, asc, eq, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import { db, previewDb, type Transaction } from '../config/db';
import { previewUrl } from '../config/preview';
import { ServiceError } from '../errors/service-error';
import { domains, productionRoutes, projects, worldEvents, worldPlayers, worldStudios } from '../models';
import { studioCapacity, type PlayerState, type StudioCreate, type StudioDesign } from '../validators/world';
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
    )).orderBy(asc(worldStudios.slot)).limit(studioCapacity);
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

async function validateSource(tx: Transaction, ownerId: string, input: StudioCreate) {
  if ('projectId' in input) {
    const [project] = await tx.select({ host: productionRoutes.host, custom: domains.hostname })
      .from(projects).innerJoin(productionRoutes, eq(productionRoutes.projectId, projects.id))
      .leftJoin(domains, activePrimary(productionRoutes.projectId))
      .where(and(live(ownerId), eq(projects.id, input.projectId))).for('share', { of: projects });
    if (!project || !siteUrl(project.custom, project.host)) throw new ServiceError(404, 'Select one of your live production projects.');
    return;
  }
  const host = new URL(input.url).hostname;
  const [marcel] = await tx.select({ hostname: domains.hostname }).from(domains)
    .where(and(isNotNull(domains.verifiedAt), or(eq(domains.hostname, host), eq(domains.hostname, host.replace(/^[^.]+/, '*')))))
    .limit(1);
  if (marcel) throw new ServiceError(409, 'This domain belongs to a Marcel project. Add it from the project list.');
}

async function firstFreeSlot(tx: Transaction) {
  const [available] = await tx.select({ slot: sql<number>`candidate` }).from(sql`generate_series(0, ${studioCapacity - 1}) candidate`)
    .leftJoin(worldStudios, sql`${worldStudios.slot} = candidate`)
    .where(isNull(worldStudios.slot)).orderBy(sql`candidate`).limit(1);
  if (!available) throw new ServiceError(409, 'All districts are full.');
  return available.slot;
}

export async function insertStudio(ownerId: string, slug: string, input: StudioCreate) {
  await db.transaction(async tx => {
    await validateSource(tx, ownerId, input);
    await tx.execute(slotLock);
    const slot = input.slot ?? await firstFreeSlot(tx);
    await tx.insert(worldStudios).values({ ...input, ownerId, slug, slot, banner: input.banner || null });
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
