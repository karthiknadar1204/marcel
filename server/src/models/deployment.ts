import type { BuildSnapshot } from '../validators/build';
import { sql } from 'drizzle-orm';
import { bigint, check, foreignKey, index, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAt } from './columns';
import { projects } from './project';

export const deploymentStatus = pgEnum('deployment_status', [
  'queued', 'preparing', 'building', 'publishing', 'ready', 'failed', 'canceled',
]);
export const deploymentEnvironment = pgEnum('deployment_environment', ['preview', 'production']);
export const deploymentTrigger = pgEnum('deployment_trigger', ['manual', 'redeploy', 'push', 'pull_request']);

export const deployments = pgTable('deployments', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  requestId: uuid('request_id'),
  promotedFromId: uuid('promoted_from_id'),
  rebuiltFromId: uuid('rebuilt_from_id'),
  buildSettings: jsonb('build_settings').$type<BuildSnapshot>(),
  environment: deploymentEnvironment('environment').notNull(),
  trigger: deploymentTrigger('trigger').notNull(),
  status: deploymentStatus('status').notNull().default('queued'),
  repositoryId: bigint('repository_id', { mode: 'number' }).notNull(),
  repository: text('repository').notNull(),
  githubInstallationId: bigint('github_installation_id', { mode: 'number' }),
  branch: text('branch').notNull(),
  commitSha: text('commit_sha').notNull(),
  commitMessage: text('commit_message').notNull(),
  commitAuthor: text('commit_author'),
  commitDate: timestamp('commit_date', { withTimezone: true }),
  root: text('root').notNull(),
  framework: text('framework').notNull(),
  packageManager: text('package_manager'),
  installCommand: text('install_command'),
  buildCommand: text('build_command'),
  outputDirectory: text('output_directory'),
  previewHost: text('preview_host'),
  runtimeVersion: text('runtime_version'),
  reportedStatus: deploymentStatus('reported_status'),
  failureReason: text('failure_reason'),
  createdAt: createdAt(),
  startedAt: timestamp('started_at', { withTimezone: true }),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
}, table => [
  check('deployments_commit_sha', sql`${table.commitSha} ~ '^[0-9a-f]{40}$'`),
  check('deployments_time_order', sql`
    ${table.startedAt} >= ${table.createdAt} and ${table.finishedAt} >= coalesce(${table.startedAt}, ${table.createdAt})
  `),
  check('deployments_finished', sql`
    (${table.status} in ('ready', 'failed', 'canceled')) = (${table.finishedAt} is not null)
  `),
  check('deployments_started', sql`
    ${table.status} in ('failed', 'canceled') or (${table.status} = 'queued') = (${table.startedAt} is null)
  `),
  uniqueIndex('deployments_project_request').on(table.projectId, table.requestId).where(sql`${table.requestId} is not null`),
  unique('deployments_project_identity').on(table.projectId, table.id),
  foreignKey({ columns: [table.projectId, table.rebuiltFromId], foreignColumns: [table.projectId, table.id] }),
  foreignKey({ columns: [table.projectId, table.promotedFromId], foreignColumns: [table.projectId, table.id] }),
  uniqueIndex('deployments_preview_host').on(table.previewHost).where(sql`${table.previewHost} is not null`),
  index('deployments_publishing').on(table.createdAt, table.id).where(sql`${table.status} = 'publishing'`),
  index('deployments_project_created_at').on(table.projectId, table.createdAt, table.id),
  index('deployments_project_environment_created_at').on(table.projectId, table.environment, table.createdAt, table.id),
  index('deployments_project_commit').on(table.projectId, table.commitSha),
  index('deployments_pending_report').on(table.createdAt).where(sql`${table.trigger} in ('push','pull_request') and ${table.reportedStatus} is distinct from ${table.status}`),
]);

export const deploymentEvents = pgTable('deployment_events', {
  deploymentId: uuid('deployment_id').notNull().references(() => deployments.id, { onDelete: 'cascade' }),
  sequence: bigint('sequence', { mode: 'number' }).generatedAlwaysAsIdentity(),
  status: deploymentStatus('status').notNull(),
  message: text('message'),
  createdAt: createdAt(),
}, table => [primaryKey({ columns: [table.deploymentId, table.sequence] })]);
