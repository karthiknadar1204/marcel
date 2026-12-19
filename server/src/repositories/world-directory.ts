import { and, asc, count, desc, eq, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { previewDb, type Transaction } from '../config/db';
import { previewUrl } from '../config/preview';
import { worldStudios, worldDesigns, worldWeeks, worldVotes, productionRoutes, domains } from '../models';
import { activePrimary } from './production';

export type Identity = { ownerId: string; guestKey: null } | { ownerId: null; guestKey: string };

export function owns(table: typeof worldStudios | typeof worldDesigns, identity: Identity) {
  return identity.ownerId !== null ? eq(table.ownerId, identity.ownerId) : eq(table.guestKey, identity.guestKey);
}

export function siteUrl(custom: string | null, host: string | null) {
  if (custom) return 'https://' + custom;
  if (!host) return null;
  const url = previewUrl(host);
  return url.startsWith('https://') ? url : null;
}

const studios = worldStudios;
export function reservedDomain(host: SQL<string>) {
  return sql<boolean>`exists (
    select 1 from ${domains} d where d.verified_at is not null
    and d.hostname in (${host}, 'www.' || ${host}, '*.' || ${host}, regexp_replace(${host}, '^[^.]+[.]', '*.'))
  ) or exists (
    select 1 from ${productionRoutes} r where r.host in (${host}, 'www.' || ${host})
  )`;
}

const domain = sql<string>`regexp_replace(lower(rtrim(split_part(world_studios.url, '/', 3), '.')), '^www[.]', '')`;
const unavailable = or(
  and(isNotNull(studios.projectId), isNull(productionRoutes.currentId)),
  and(isNotNull(studios.url), sql`(${reservedDomain(domain)})`),
);

export function withdrawn(tx: Transaction) {
  return tx.select({
    slug: studios.slug, name: studios.name, category: studios.category, color: studios.color,
    ownerId: studios.ownerId, guestKey: studios.guestKey, projectId: studios.projectId,
    externalUrl: studios.url, submittedUrl: studios.submittedUrl, host: productionRoutes.host,
    visits: studios.visits, votes: studios.votes, clicks: studios.clicks, description: studios.description,
    guide: studios.guide, furniture: studios.furniture,
  }).from(studios).leftJoin(productionRoutes, eq(studios.projectId, productionRoutes.projectId))
    .where(unavailable);
}

const active = isNotNull(studios.slot);
function visibleLayout(identity: Identity | null) {
  const layout = studios.furniture;
  if (!identity) return layout;
  return sql<typeof layout._.data>`case
    when ${owns(studios, identity)} or ${layout} is null or not (${layout} @? '$[*].image') then ${layout}
    else (
      select jsonb_agg(case when piece ? 'image'
        then jsonb_set(piece, '{image}', to_jsonb('/api/world/studios/' || ${studios.slug}
          || '/art/' || (position - 1) || '?v=' || (extract(epoch from ${studios.updatedAt}) * 1000)::bigint))
        else piece end order by position)
      from jsonb_array_elements(${layout}) with ordinality as items(piece, position)
    ) end`;
}

const ranking = sql<number>`row_number() over (
  partition by (${studios.slot} is not null)
  order by ${studios.votes} desc, ${studios.lastVoteAt} asc, ${studios.createdAt} asc, ${studios.slug}
)::int`;
const queuePosition = sql<number>`(select count(*)::int + 1 from world_studios pending
  where pending.slot is null and (pending.created_at, pending.slug) < (${studios.createdAt}, ${studios.slug}))`;

export function listings(connection: Transaction | typeof previewDb, identity: Identity | null, voter: string | null) {
  const visible = identity ? or(active, owns(studios, identity)) : active;
  const live = or(isNull(studios.projectId), isNotNull(productionRoutes.currentId));
  const voted = voter ? sql<boolean>`exists(select 1 from ${worldVotes}
    where ${worldVotes.slug} = ${studios.slug} and ${worldVotes.voter} = ${voter})` : sql<boolean>`false`;
  return connection.select({
    slug: studios.slug, slot: studios.slot, name: studios.name, description: studios.description,
    guide: studios.guide, createdAt: studios.createdAt,
    category: studios.category, color: studios.color, externalUrl: studios.url, furniture: visibleLayout(identity),
    host: productionRoutes.host, custom: domains.hostname, projectId: studios.projectId, ownerId: studios.ownerId,
    guestKey: studios.guestKey, votes: studios.votes, voted,
    rank: sql<number | null>`case when ${active} then ${ranking} end`,
    queuePosition: sql<number | null>`case when ${studios.slot} is null then ${queuePosition} end`,
    banner: sql<boolean>`${studios.banner} is not null`, updatedAt: studios.updatedAt,
    visits: studios.visits, clicks: studios.clicks,
  }).from(studios)
    .leftJoin(productionRoutes, eq(studios.projectId, productionRoutes.projectId))
    .leftJoin(domains, activePrimary(productionRoutes.projectId))
    .where(and(visible, live))
    .orderBy(asc(studios.slot), asc(studios.createdAt), asc(studios.slug));
}

export type StudioRow = Awaited<ReturnType<typeof listings>>[number];

export function currentWeek(connection: Transaction | typeof previewDb) {
  return connection.select({ startsAt: worldWeeks.startsAt }).from(worldWeeks)
    .orderBy(desc(worldWeeks.startsAt)).limit(1);
}

export function directory(identity: Identity, voter: string) {
  return previewDb.batch([
    currentWeek(previewDb),
    listings(previewDb, identity, voter),
    previewDb.select({ queued: count() }).from(studios).where(isNull(studios.slot)),
    previewDb.select({
      design: worldDesigns.design, projectId: worldDesigns.projectId,
      banner: sql<boolean>`${worldDesigns.banner} is not null`, savedAt: worldDesigns.savedAt,
    }).from(worldDesigns).where(owns(worldDesigns, identity)).orderBy(desc(worldDesigns.savedAt)),
    previewDb.select({
      startsAt: worldWeeks.startsAt, standings: worldWeeks.standings,
      banner: sql<boolean>`${worldWeeks.banner} is not null`,
    }).from(worldWeeks).where(isNotNull(worldWeeks.standings)).orderBy(desc(worldWeeks.startsAt)),
    previewDb.select({ slug: studios.slug }).from(studios)
      .leftJoin(productionRoutes, eq(studios.projectId, productionRoutes.projectId)).where(unavailable).limit(1),
  ]);
}
