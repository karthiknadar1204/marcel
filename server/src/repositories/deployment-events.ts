import { and, eq, gt, sql } from 'drizzle-orm';
import { db, type Transaction } from '../config/db';
import { deploymentEvents } from '../models';

export const notifyDeployment = sql`pg_notify('marcel_' || replace(${deploymentEvents.deploymentId}::text, '-', ''), '')`;

export async function recordEvent(tx: Transaction, event: typeof deploymentEvents.$inferInsert) {
  await tx.insert(deploymentEvents).values(event).returning({ notice: notifyDeployment });
}

export function eventsAfter(id: string, sequence: number) {
  return db.select({ sequence: deploymentEvents.sequence, status: deploymentEvents.status, message: deploymentEvents.message })
    .from(deploymentEvents).where(and(eq(deploymentEvents.deploymentId, id), gt(deploymentEvents.sequence, sequence)))
    .orderBy(deploymentEvents.sequence);
}
