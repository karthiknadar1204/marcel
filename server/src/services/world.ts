import { createHash } from 'node:crypto';
import { directory, listings, siteUrl, type Identity, type StudioRow } from '../repositories/world-directory';
import { openWeek } from '../repositories/world-week';
import { previewDb } from '../config/db';
import { capacity, categoryFor, weekDuration, weekStart } from './world-competition';
import { ServiceError } from '../errors/service-error';
import * as repo from '../repositories/world';
import type { PlayerUpdate, StudioCreate, StudioDesign, StudioEvent } from '../validators/world';
import { refreshStudios } from './world-live';

export type Member = { id: string; name: string; workspaceSlug?: string | null };

function studioView(row: StudioRow, identity: Identity) {
  const { slug, slot, name, description, color, visits, clicks, projectId, votes, voted, rank, queuePosition } = row;
  const url = row.externalUrl ?? siteUrl(row.custom, row.host);
  if (!url) return [];
  const mine = identity.ownerId !== null ? identity.ownerId === row.ownerId : identity.guestKey === row.guestKey;
  const hosted = projectId !== null;
  return [{
    slug, slot: slot ?? 0, name, description, category: categoryFor(row.category), color, visits, clicks, url, mine, hosted,
    guide: row.guide, publishedAt: row.createdAt.toISOString(),
    votes, voted, rank, status: slot === null ? 'queued' : 'active', queuePosition,
    projectId: mine ? projectId : null, furniture: row.furniture, verified: hosted, ownership: null,
    banner: row.banner ? (slot === null ? '/api/world/designs/' : '/api/world/studios/') + slug + '/banner?v=' + row.updatedAt.getTime() : '',
  }];
}

async function player(member: Member | null) {
  if (!member) return null;
  const { id, name, workspaceSlug } = member;
  const [progress, available] = await Promise.all([repo.getPlayer(id), repo.ownedProjects(id)]);
  const projects = available.flatMap(({ id, name, custom, host }) => {
    const url = siteUrl(custom, host);
    return url ? [{ id, name, url }] : [];
  });
  return {
    id, name, workspaceSlug, projects, profile: progress?.profile ?? null, pose: progress?.pose ?? null,
    progress: progress?.progress ?? null, saved: progress?.saved ?? [], savedAt: progress?.updatedAt.getTime() ?? 0,
  };
}

export async function savePlayer(currentUserId: string, update: PlayerUpdate) {
  const { userId, ...payload } = update;
  if (userId !== currentUserId) throw new ServiceError(403, 'Your account changed. Reopen the world to continue.');
  if (!('savedAt' in payload)) return repo.savePlayer(currentUserId, payload, new Date());
  const { savedAt, ...state } = payload;
  const now = Date.now();
  const timestamp = savedAt > now + 5000 ? now : savedAt;
  return repo.savePlayer(currentUserId, state, new Date(timestamp));
}

async function readDirectory(identity: Identity, voter: string) {
  const data = await directory(identity, voter);
  const [[week], listings, [{ queued }], , , unavailable] = data;
  const vacancy = queued > 0 && listings.filter(studio => studio.slot !== null).length < capacity;
  if (!vacancy && !unavailable.length && week?.startsAt.getTime() === weekStart(new Date()).getTime()) return data;
  await openWeek();
  refreshStudios();
  return directory(identity, voter);
}

export async function world(member: Member | null, identity: Identity, voter: string) {
  const [data, me] = await Promise.all([readDirectory(identity, voter), player(member)]);
  const [[{ startsAt }], rows, [{ queued }], saved, weeks] = data;
  const all = rows.flatMap(row => studioView(row, identity));
  const studios = all.filter(s => s.status === 'active');
  const past = saved.map(({ design, projectId, banner, savedAt }) => ({
    ...design, mine: true, slot: 0, hosted: !!projectId, verified: !!projectId, projectId,
    status: 'past', voted: false, queuePosition: null, ownership: null,
    banner: banner ? '/api/world/designs/' + design.slug + '/banner?v=' + savedAt.getTime() : '',
  }));
  const history = weeks.flatMap(({ startsAt, standings, banner }) => {
    if (!standings?.length) return [];
    const first = standings[0];
    return [{
      startsAt,
      standings: banner
        ? [{ ...first, banner: '/api/world/weeks/' + startsAt.toISOString().slice(0, 10) + '/banner' }, ...standings.slice(1)]
        : standings,
    }];
  });
  return {
    studios, me, history, mine: [...all.filter(s => s.status === 'queued'), ...past],
    week: { startsAt, endsAt: new Date(startsAt.getTime() + weekDuration), queued },
  };
}

async function changed(identity: Identity, voter: string, slug: string, notify: boolean) {
  if (notify) refreshStudios();
  const rows = await listings(previewDb, identity, voter);
  const [studio] = rows.filter(row => row.slug === slug).flatMap(row => studioView(row, identity));
  if (!studio) throw new ServiceError(404, 'Studio not found.');
  return { studio };
}

export async function addStudio(identity: Identity, voter: string, input: StudioCreate) {
  const base = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const prefix = (!base || base === 'pick' || base.startsWith('pick-') ? 'studio' : base);
  const slug = prefix + '-' + crypto.randomUUID().slice(0, 8);
  await repo.insertStudio(identity, slug, input);
  return changed(identity, voter, slug, true);
}

export async function editStudio(identity: Identity, voter: string, slug: string, design: StudioDesign) {
  await repo.editStudio(identity, slug, design);
  return changed(identity, voter, slug, true);
}

export async function upvoteStudio(identity: Identity, voter: string, slug: string, startsAt: string) {
  const added = await repo.vote(slug, voter, startsAt);
  const result = await changed(identity, voter, slug, added);
  if (result.studio.status !== 'active') throw new ServiceError(409, 'Voting opens when the studio joins the city.');
  return result;
}

export async function resubmitStudio(identity: Identity, voter: string, slug: string) {
  await repo.resubmitStudio(identity, slug);
  return changed(identity, voter, slug, true);
}

export async function deleteStudio(identity: Identity, slug: string) {
  await repo.removeStudio(identity, slug);
  refreshStudios();
}

export async function recordEvent(slug: string, { kind, visitor }: StudioEvent) {
  if (kind === 'click') return repo.recordClick(slug);
  const key = createHash('sha256').update(slug + ':' + visitor).digest('hex');
  return repo.recordUnique(slug, kind, key);
}
