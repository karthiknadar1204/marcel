import { createHash } from 'node:crypto';
import { Resolver } from 'node:dns/promises';
import { auth } from '../config/auth';
import { ServiceError } from '../errors/service-error';
import * as repo from '../repositories/world';
import type { PlayerUpdate, StudioCreate, StudioDesign, StudioEvent } from '../validators/world';
import { ownership, verifyOwnership } from './domain-dns';
import { refreshStudios } from './world-live';

type StudioRow = Awaited<ReturnType<typeof repo.listStudios>>[number];

function studioView(row: StudioRow, userId?: string) {
  const { slug, slot, name, description, category, color, visits, clicks, projectId } = row;
  const url = row.externalUrl ?? repo.siteUrl(row.custom, row.host);
  if (!url) return [];
  const mine = row.ownerId === userId;
  const hosted = projectId !== null;
  const verified = hosted || row.verifiedAt !== null;
  return [{
    slug, slot, name, description, category, color, visits, clicks, url, mine, hosted, verified,
    projectId: mine ? projectId : null,
    furniture: row.furniture,
    ownership: mine && !verified ? ownership({ hostname: new URL(url).hostname, token: row.token }) : null,
    banner: row.banner ? '/api/world/studios/' + slug + '/banner?v=' + row.updatedAt.getTime() : '',
  }];
}

async function player(headers: Headers) {
  const session = await auth.api.getSession({ headers });
  if (!session) return null;
  const { id, name, workspaceSlug } = session.user;
  const [progress, available] = await Promise.all([repo.getPlayer(id), repo.ownedProjects(id)]);
  const projects = available.flatMap(({ id, name, custom, host }) => {
    const url = repo.siteUrl(custom, host);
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

export async function world(headers: Headers) {
  const [rows, me] = await Promise.all([repo.listStudios(), player(headers)]);
  return { studios: rows.flatMap(row => studioView(row, me?.id)), me };
}

async function changed(ownerId: string, slug: string) {
  refreshStudios();
  const rows = await repo.listStudios(slug);
  const [studio] = rows.flatMap(row => studioView(row, ownerId));
  if (!studio) throw new ServiceError(404, 'Studio not found.');
  return { studio };
}

export async function addStudio(ownerId: string, input: StudioCreate) {
  const base = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const prefix = (!base || base === 'pick' || base.startsWith('pick-') ? 'studio' : base);
  const slug = prefix + '-' + crypto.randomUUID().slice(0, 8);
  await repo.insertStudio(ownerId, slug, input);
  return changed(ownerId, slug);
}

export async function editStudio(ownerId: string, slug: string, design: StudioDesign) {
  await repo.editStudio(ownerId, slug, design);
  return changed(ownerId, slug);
}

export async function verifyStudio(ownerId: string, slug: string) {
  const record = await repo.verificationRecord(ownerId, slug);
  await verifyOwnership(record, new Resolver({ timeout: 2500, tries: 2 }));
  await repo.markVerified(ownerId, slug, record.token);
  return changed(ownerId, slug);
}

export async function deleteStudio(ownerId: string, slug: string) {
  await repo.removeStudio(ownerId, slug);
  refreshStudios();
}

export async function recordEvent(slug: string, { kind, visitor }: StudioEvent) {
  if (kind === 'click') return repo.recordClick(slug);
  const key = createHash('sha256').update(slug + ':' + visitor).digest('hex');
  return repo.recordUnique(slug, kind, key);
}
