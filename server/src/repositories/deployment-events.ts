import { and, eq, gt, sql } from 'drizzle-orm';
import { Client } from '@neondatabase/serverless';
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

export async function listen(id: string, notify: () => void, disconnect: () => void) {
  const direct = new URL(process.env.DATABASE_URL!);
  direct.hostname = direct.hostname.replace('-pooler.', '.');
  const client = new Client({ connectionString: direct.href, connectionTimeoutMillis: 8000 });
  client.on('notification', notify);
  client.on('error', disconnect);
  client.on('end', disconnect);
  try {
    await client.connect();
    await client.query('LISTEN marcel_' + id.replaceAll('-', ''));
    return client;
  } catch (error) {
    await client.end();
    throw error;
  }
}
