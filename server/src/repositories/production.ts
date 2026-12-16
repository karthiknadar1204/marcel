import { and, desc, eq, isNotNull, ne, sql } from 'drizzle-orm';
import { db, type Transaction } from '../config/db';
import { buildJobs, domains, branchRoutes, deployments, productionReleases, productionRoutes, projects, user } from '../models';
import { previewUrl, productionHost } from '../config/preview';
import { routeVersion } from '../integrations/aws/runtime';
import { productionDomain } from '../integrations/aws/cdn';

type Route = typeof productionRoutes.$inferSelect;
type Project = Pick<typeof projects.$inferSelect, 'id' | 'name'>;
type Action = typeof productionReleases.$inferInsert['action'];

export async function lockRoute(tx: Transaction, project: Project) {
  await tx.insert(productionRoutes).values({
    projectId: project.id, host: productionHost(project.name, project.id),
  }).onConflictDoNothing({ target: productionRoutes.projectId });
  const [route] = await tx.select().from(productionRoutes).where(eq(productionRoutes.projectId, project.id)).for('update');
  return route;
}

export function scheduleProduction(tx: Transaction, route: Route, deploymentId: string) {
  return tx.update(productionRoutes).set({ pendingId: deploymentId, revision: route.revision + 1 })
    .where(eq(productionRoutes.projectId, route.projectId));
}

export function clearPending(tx: Transaction, projectId: string, deploymentId: string) {
  return tx.update(productionRoutes).set({ pendingId: null, revision: sql`${productionRoutes.revision} + 1` })
    .where(and(eq(productionRoutes.projectId, projectId), eq(productionRoutes.pendingId, deploymentId)));
}

export function prepareDomain(projectId: string, deploymentId: string, version: string) {
  return db.transaction(async tx => {
    const match = and(eq(productionRoutes.projectId, projectId), eq(productionRoutes.pendingId, deploymentId));
    const [route] = await tx.select().from(productionRoutes).where(match).for('update');
    if (!route || route.currentId) return;
    const origin = await routeVersion(projectId, 'production', version);
    if (route.host.endsWith('.cloudfront.net')) return route.host;
    const host = await productionDomain(projectId, origin);
    await tx.update(productionRoutes).set({ host }).where(match);
    return host;
  });
}

export async function switchProduction(tx: Transaction, route: Route, action: Action, deploymentId: string, actorId: string | null, reason?: string) {
  const { projectId, currentId: previousId } = route;
  const autoAssign = action === 'rollback' ? false : action === 'resume' ? true : route.autoAssign;
  const revision = route.revision + 1;
  const [target] = await tx.select({ version: deployments.runtimeVersion }).from(deployments)
    .where(and(eq(deployments.projectId, projectId), eq(deployments.id, deploymentId), eq(deployments.status, 'ready')));
  let host = route.host;
  if (target?.version && previousId !== deploymentId) {
    const origin = await routeVersion(projectId, 'production', target.version);
    if (!host.endsWith('.cloudfront.net')) host = await productionDomain(projectId, origin);
  }
  await tx.update(productionRoutes).set({
    host, currentId: deploymentId, pendingId: action === 'resume' ? route.pendingId : null, autoAssign, revision,
  }).where(eq(productionRoutes.projectId, projectId));
  await tx.insert(productionReleases).values({ projectId, revision, action, actorId, reason, previousId, deploymentId, autoAssign });
}

export async function assignPublished(tx: Transaction, projectId: string, deploymentId: string, promoted: boolean) {
  const [route] = await tx.select().from(productionRoutes).where(and(
    eq(productionRoutes.projectId, projectId), eq(productionRoutes.pendingId, deploymentId),
  )).for('update');
  if (!route) return;
  const [project] = await tx.select({ userId: projects.userId }).from(projects).where(eq(projects.id, projectId));
  await switchProduction(tx, route, promoted ? 'promote' : 'deploy', deploymentId, project.userId);
}

export function activePrimary(projectId: typeof productionRoutes.projectId) {
  return and(eq(domains.projectId, projectId), eq(domains.primary, true), eq(domains.removing, false),
    eq(domains.routing, true), eq(domains.tls, 'active'), isNotNull(domains.verifiedAt));
}

const releaseFields = {
  id: deployments.id, createdAt: deployments.createdAt, commitSha: deployments.commitSha,
  commitMessage: deployments.commitMessage, commitAuthor: deployments.commitAuthor,
  branch: deployments.branch, environment: deployments.environment, previewHost: deployments.previewHost,
};

function releaseDetails({ previewHost, ...fields }: Pick<typeof deployments.$inferSelect, keyof typeof releaseFields>) {
  return { ...fields, previewUrl: previewHost ? previewUrl(previewHost) : null };
}

export async function latestReady(projectId: string) {
  const [deployment] = await db.select(releaseFields).from(deployments).where(and(
    eq(deployments.projectId, projectId), eq(deployments.status, 'ready'), isNotNull(deployments.previewHost),
  )).orderBy(desc(deployments.createdAt), desc(deployments.id)).limit(1);
  return deployment ? releaseDetails(deployment) : null;
}

export async function rollbackTarget(projectId: string, currentId: string) {
  const [previous] = await db.select({ id: deployments.id, commitSha: deployments.commitSha })
    .from(productionReleases)
    .innerJoin(deployments, eq(deployments.id, productionReleases.deploymentId))
    .innerJoin(buildJobs, eq(buildJobs.deploymentId, deployments.id))
    .where(and(
      eq(productionReleases.projectId, projectId), ne(productionReleases.deploymentId, currentId),
      eq(deployments.environment, 'production'), eq(deployments.status, 'ready'),
      isNotNull(deployments.previewHost), isNotNull(buildJobs.artifact),
    )).orderBy(desc(productionReleases.revision)).limit(1);
  return previous ?? null;
}

export async function productionState(project: Project) {
  const [route] = await db.select({
    custom: domains.hostname, host: productionRoutes.host, revision: productionRoutes.revision, autoAssign: productionRoutes.autoAssign,
    pendingId: productionRoutes.pendingId,
    current: releaseFields,
  }).from(productionRoutes).leftJoin(domains, activePrimary(productionRoutes.projectId)).leftJoin(deployments, eq(deployments.id, productionRoutes.currentId))
    .where(eq(productionRoutes.projectId, project.id));
  const generatedUrl = previewUrl(route?.host ?? productionHost(project.name, project.id));
  return {
    generatedUrl, url: route?.custom ? 'https://' + route.custom : generatedUrl,
    current: route?.current ? releaseDetails(route.current) : null, autoAssign: route?.autoAssign ?? true,
    revision: route?.revision ?? 0, pendingId: route?.pendingId ?? null,
  };
}

export async function branchDomains(projectId: string) {
  const rows = await db.select({
    branch: branchRoutes.branch, host: branchRoutes.host, deploymentId: branchRoutes.deploymentId,
  }).from(branchRoutes).where(eq(branchRoutes.projectId, projectId)).orderBy(branchRoutes.branch);
  return rows.flatMap(({ host, ...row }) => host ? [{ ...row, url: previewUrl(host) }] : []);
}

export function releaseHistory(projectId: string, offset: number, limit: number) {
  return db.select({
    revision: productionReleases.revision, action: productionReleases.action,
    reason: productionReleases.reason,
    actor: sql<string>`case when ${productionReleases.reason} is not null then 'Automatic rollback' else coalesce(${user.name}, 'Former member') end`,
    previousId: productionReleases.previousId, deploymentId: productionReleases.deploymentId,
    createdAt: productionReleases.createdAt, autoAssign: productionReleases.autoAssign,
    commitSha: deployments.commitSha, commitMessage: deployments.commitMessage,
  }).from(productionReleases)
    .innerJoin(deployments, eq(deployments.id, productionReleases.deploymentId))
    .leftJoin(user, eq(user.id, productionReleases.actorId))
    .where(eq(productionReleases.projectId, projectId))
    .orderBy(desc(productionReleases.revision)).limit(limit).offset(offset);
}


export async function previouslyLive(tx: Transaction, projectId: string, deploymentId: string) {
  const [prior] = await tx.select({ id: productionReleases.deploymentId }).from(productionReleases)
    .where(and(eq(productionReleases.projectId, projectId), eq(productionReleases.deploymentId, deploymentId))).limit(1);
  return !!prior;
}
