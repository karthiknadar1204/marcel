import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { createdAt, updatedAt } from './columns';
import { deployments } from './deployment';

export const buildJobStatus = pgEnum('build_job_status', ['queued', 'running', 'prepared', 'succeeded', 'failed', 'canceled']);

export type BuildArtifact = { key: string; size: number; sha256: string };

export const buildJobs = pgTable('build_jobs', {
  deploymentId: uuid('deployment_id').primaryKey().references(() => deployments.id, { onDelete: 'cascade' }),
  status: buildJobStatus('status').notNull().default('queued'),
  attempts: integer('attempts').notNull().default(0),
  availableAt: timestamp('available_at', { withTimezone: true }).notNull().defaultNow(),
  leaseToken: uuid('lease_token'),
  leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
  buildStartedAt: timestamp('build_started_at', { withTimezone: true }),
  buildFinishedAt: timestamp('build_finished_at', { withTimezone: true }),
  taskArn: text('task_arn'),
  artifact: jsonb('artifact').$type<BuildArtifact>(),
  variables: jsonb('variables').$type<{ key: string; encryptedValue: string }[]>().notNull().default([]),
  lastError: text('last_error'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, table => [
  check('build_jobs_attempts', sql`${table.attempts} >= 0`),
  check('build_jobs_lease', sql`
    (${table.status} = 'running') = (${table.leaseToken} is not null)
    and (${table.status} = 'running') = (${table.leaseExpiresAt} is not null)
  `),
  index('build_jobs_pending').on(table.availableAt, table.deploymentId).where(sql`${table.status} = 'queued'`),
  index('build_jobs_prepared').on(table.updatedAt, table.deploymentId).where(sql`${table.status} = 'prepared'`),
  index('build_jobs_expiring').on(table.leaseExpiresAt, table.deploymentId).where(sql`${table.status} = 'running'`),
]);
