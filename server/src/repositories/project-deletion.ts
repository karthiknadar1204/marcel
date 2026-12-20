import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { db, type Transaction } from '../config/db';
import { ServiceError } from '../errors/service-error';
import { deployments, domains, projects } from '../models';

async function removeProject(tx: Transaction, id: string) {
  const releases = await tx.select({ id: deployments.id }).from(deployments)
    .where(and(eq(deployments.projectId, id), isNotNull(deployments.previewHost)));
  await tx.delete(projects).where(eq(projects.id, id));
  return releases;
}

export function requestProjectDeletion(userId: string, id: string) {
  return db.transaction(async tx => {
    const [project] = await tx.select({ requested: projects.deletionRequestedAt }).from(projects)
      .where(and(eq(projects.userId, userId), eq(projects.id, id))).for('update');
    if (!project) throw new ServiceError(404, 'Project not found.');
    if (project.requested) return null;

    await tx.delete(domains).where(and(
      eq(domains.projectId, id), isNull(domains.verifiedAt), isNull(domains.tenantId),
    ));
    const remaining = await tx.update(domains).set({ removing: true })
      .where(eq(domains.projectId, id)).returning({ id: domains.id });
    if (!remaining.length) return removeProject(tx, id);

    await tx.update(projects).set({ deletionRequestedAt: sql`now()` }).where(eq(projects.id, id));
    return null;
  });
}

export function pendingProjectDeletions() {
  return db.select({ id: projects.id }).from(projects)
    .where(isNotNull(projects.deletionRequestedAt)).orderBy(projects.deletionRequestedAt);
}

export function projectDisconnections(id: string) {
  return db.select({ domain: domains }).from(domains).innerJoin(projects, eq(domains.projectId, projects.id))
    .where(and(eq(projects.id, id), isNotNull(projects.deletionRequestedAt), eq(domains.removing, true)))
    .orderBy(domains.primary);
}

export function releaseHostname(projectId: string, id: string) {
  return db.delete(domains).where(and(eq(domains.id, id), eq(domains.projectId, projectId), eq(domains.removing, true)));
}

export function setDeletionError(id: string, deletionError: string | null) {
  return db.update(projects).set({ deletionError })
    .where(and(eq(projects.id, id), isNotNull(projects.deletionRequestedAt),
      sql`${projects.deletionError} is distinct from ${deletionError}`));
}

export function finishProjectDeletion(id: string) {
  return db.transaction(async tx => {
    const [project] = await tx.select({ id: projects.id }).from(projects)
      .where(and(eq(projects.id, id), isNotNull(projects.deletionRequestedAt))).for('update');
    if (!project) return null;
    const [attached] = await tx.select({ id: domains.id }).from(domains).where(eq(domains.projectId, id)).limit(1);
    if (attached) return null;
    return removeProject(tx, id);
  });
}
