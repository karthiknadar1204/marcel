import { and, desc, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { db, type Transaction } from '../config/db';
import { ServiceError } from '../errors/service-error';
import { domains, productionRoutes, projects } from '../models';
import { lockProject } from './project';

export function projectDomains(projectId: string) {
  return db.select().from(domains).where(eq(domains.projectId, projectId)).orderBy(desc(domains.primary), domains.createdAt);
}

export function pendingDomains() {
  return db.select({ id: domains.id, projectId: domains.projectId, userId: projects.userId })
    .from(domains).innerJoin(projects, eq(domains.projectId, projects.id))
    .leftJoin(productionRoutes, eq(domains.projectId, productionRoutes.projectId))
    .where(and(isNull(projects.deletionRequestedAt), or(eq(domains.removing, true), and(
      sql`${domains.verifiedAt} > now() - interval '72 hours'`,
      isNotNull(productionRoutes.currentId), sql`${productionRoutes.host} like '%.cloudfront.net'`,
      or(inArray(domains.tls, ['pending', 'pending-validation', 'issued']),
        and(eq(domains.tls, 'active'), eq(domains.routing, false))),
    ))));
}

export async function lockDomains(tx: Transaction, userId: string, projectId: string) {
  await lockProject(tx, userId, projectId);
  return tx.select().from(domains).where(eq(domains.projectId, projectId)).for('update');
}

export async function lockDomain(tx: Transaction, userId: string, projectId: string, id: string) {
  const rows = await lockDomains(tx, userId, projectId);
  const row = rows.find(item => item.id === id);
  if (!row) throw new ServiceError(404, 'Domain not found.');
  return { row, rows };
}

export async function requireProduction(tx: Transaction, projectId: string) {
  const [route] = await tx.select({ host: productionRoutes.host }).from(productionRoutes)
    .where(and(eq(productionRoutes.projectId, projectId), isNotNull(productionRoutes.currentId)));
  if (!route?.host.endsWith('.cloudfront.net')) {
    throw new ServiceError(409, 'Deploy the project to production before connecting this domain.');
  }
}
