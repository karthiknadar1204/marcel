import { createHash, randomBytes, randomInt } from 'node:crypto';
import { and, eq, gt, isNull, lte, sql } from 'drizzle-orm';
import { db, type Transaction } from '../config/db';
import type { DeviceGrant } from '../models/cli';
import { cliDevices, cliTokens, user } from '../models';
import { ServiceError } from '../errors/service-error';
import { findProjectName } from '../repositories/project';

const basicScopes = ['projects:read', 'deployments:read', 'deployments:preview', 'environment:read', 'environment:write', 'domains:read', 'logs:read', 'observability:read', 'analytics:read', 'analytics:write'] as const;
export const agentScopes = [...basicScopes, 'revenue:read', 'deployments:production', 'domains:write'] as const;
export type CliScope = typeof agentScopes[number] | 'projects:create' | 'tokens:manage';
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const secret = () => randomBytes(32).toString('base64url');
const metadata = {
  id: cliTokens.id, name: cliTokens.name, scopes: cliTokens.scopes, projectId: cliTokens.projectId,
  createdAt: cliTokens.createdAt, expiresAt: cliTokens.expiresAt,
};

const codeKey = (code: string, projectId?: string) => digest(projectId ? code + ':' + projectId : code);

export async function requestDevice(projectId?: string) {
  const code = Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join('');
  const device = secret();
  const expiresAt = new Date(Date.now() + 600_000);
  await db.delete(cliDevices).where(lte(cliDevices.expiresAt, sql`now()`));
  await db.insert(cliDevices).values({ digest: digest(device), codeDigest: codeKey(code, projectId), expiresAt });
  const url = new URL('/device', process.env.BETTER_AUTH_URL);
  if (projectId) url.searchParams.set('project', projectId);
  return { code: code.slice(0, 4) + '-' + code.slice(4), device, expiresAt, interval: 3,
    verificationUrl: url.href };
}

export async function decideDevice(userId: string, code: string, decision: DeviceGrant | 'deny', projectId?: string) {
  if (projectId && !await findProjectName(userId, projectId)) throw new ServiceError(404, 'Project not found.');
  const [device] = await db.update(cliDevices).set({
    userId, decision: projectId && decision !== 'deny' ? `${decision}:${projectId}` : decision,
  }).where(and(
    eq(cliDevices.codeDigest, codeKey(code, projectId)), isNull(cliDevices.decision), gt(cliDevices.expiresAt, sql`now()`),
  )).returning({ decision: cliDevices.decision });
  if (!device) throw new ServiceError(422, 'Invalid, expired or already used code.');
  return device;
}

async function issue(store: Transaction | typeof db, userId: string, name: string, scopes: CliScope[], projectId: string | null, days: number) {
  const token = 'mcl_' + secret();
  const [record] = await store.insert(cliTokens).values({
    digest: digest(token), userId, name, scopes, projectId, expiresAt: new Date(Date.now() + days * 86_400_000),
  }).returning(metadata);
  return { ...record, token };
}

export async function exchangeDevice(device: string) {
  return db.transaction(async tx => {
    const match = and(eq(cliDevices.digest, digest(device)), gt(cliDevices.expiresAt, sql`now()`));
    const [row] = await tx.select().from(cliDevices).where(match).for('update');
    if (!row) throw new ServiceError(422, 'Code expired or already used. Run marcel login again.');
    if (!row.decision || !row.userId) return { status: 'pending' as const };
    await tx.delete(cliDevices).where(match);
    if (row.decision === 'deny') return { status: 'denied' as const };
    const [decision, projectId] = row.decision.split(':');
    const scopes: CliScope[] = [...basicScopes];
    if (decision === 'production' || decision === 'production-domains') scopes.push('deployments:production');
    if (decision === 'domains' || decision === 'production-domains') scopes.push('domains:write');
    const credential = projectId
      ? await issue(tx, row.userId, 'Marcel CLI session', scopes, projectId, 1 / 24)
      : await issue(tx, row.userId, 'Marcel CLI', [...scopes, 'projects:create', 'tokens:manage'], null, 30);
    return { status: 'approved' as const, token: credential.token };
  });
}

export async function authenticate(token: string) {
  const [record] = await db.select({ ...metadata, userId: user.id, workspace: user.workspaceSlug })
    .from(cliTokens).innerJoin(user, eq(user.id, cliTokens.userId))
    .where(and(eq(cliTokens.digest, digest(token)), gt(cliTokens.expiresAt, sql`now()`)));
  return record;
}

export function listTokens(userId: string) {
  return db.select(metadata).from(cliTokens).where(and(eq(cliTokens.userId, userId), gt(cliTokens.expiresAt, sql`now()`)));
}

export async function revokeToken(userId: string, id: string) {
  const [result] = await db.delete(cliTokens).where(and(eq(cliTokens.id, id), eq(cliTokens.userId, userId)))
    .returning({ id: cliTokens.id });
  if (!result) throw new ServiceError(404, 'Token not found.');
  return result;
}

export async function issueAgentToken(userId: string, name: string, scopes: CliScope[], projectId: string, days: number) {
  if (!await findProjectName(userId, projectId)) throw new ServiceError(404, 'Project not found.');
  return issue(db, userId, name, scopes, projectId, days);
}
