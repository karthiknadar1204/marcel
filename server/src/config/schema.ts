import { sql } from 'drizzle-orm';
import {
  bigint, boolean, check, foreignKey, index, integer, jsonb, pgEnum, pgSequence, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';
import type { ProjectRevision } from '../framework';

const createdAt = () => timestamp('created_at', { withTimezone: true }).defaultNow().notNull();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).defaultNow().notNull();

export const workspaceSuffix = pgSequence('workspace_suffix', { startWith: 1000 });

export const user = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  workspaceSlug: text('workspace_slug').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const account = pgTable('accounts', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  providerId: text('provider_id').notNull(),
  accountId: text('account_id').notNull(),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
  scope: text('scope'),
  password: text('password'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, table => [
  uniqueIndex('accounts_provider_identity').on(table.providerId, table.accountId),
  index('accounts_user').on(table.userId),
]);

export const session = pgTable('sessions', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, table => [index('sessions_user').on(table.userId)]);

export const verification = pgTable('verifications', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, table => [index('verifications_identifier').on(table.identifier)]);

export const projects = pgTable('projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  githubAccountId: text('github_account_id').notNull(),
  githubInstallationId: bigint('github_installation_id', { mode: 'number' }),
  repositoryId: bigint('repository_id', { mode: 'number' }).notNull(),
  repository: text('repository').notNull(),
  private: boolean('private').notNull(),
  branch: text('branch').notNull(),
  root: text('root').notNull(),
  source: jsonb('source').$type<ProjectRevision>(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, table => [
  uniqueIndex('projects_owner_name').on(table.userId, sql`lower(${table.name})`),
  uniqueIndex('projects_owner_source').on(table.userId, table.repositoryId, table.root),
]);

export const variableTarget = pgEnum('variable_target', ['both', 'production', 'preview']);

export const projectVariables = pgTable('project_variables', {
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  target: variableTarget('target').notNull(),
  encryptedValue: text('encrypted_value').notNull(),
}, table => [primaryKey({ columns: [table.projectId, table.key, table.target] })]);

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
  foreignKey({ columns: [table.projectId, table.promotedFromId], foreignColumns: [table.projectId, table.id] }),
  uniqueIndex('deployments_preview_host').on(table.previewHost).where(sql`${table.previewHost} is not null`),
  index('deployments_publishing').on(table.createdAt, table.id).where(sql`${table.status} = 'publishing'`),
  index('deployments_project_created_at').on(table.projectId, table.createdAt, table.id),
  index('deployments_project_environment_created_at').on(table.projectId, table.environment, table.createdAt, table.id),
  index('deployments_project_commit').on(table.projectId, table.commitSha),
]);

export const productionRoutes = pgTable('production_routes', {
  projectId: uuid('project_id').primaryKey().references(() => projects.id, { onDelete: 'cascade' }),
  host: text('host').notNull().unique(),
  currentId: uuid('current_id'),
  pendingId: uuid('pending_id'),
  autoAssign: boolean('auto_assign').notNull().default(true),
  revision: integer('revision').notNull().default(0),
}, table => [
  foreignKey({ columns: [table.projectId, table.currentId], foreignColumns: [deployments.projectId, deployments.id] }),
  foreignKey({ columns: [table.projectId, table.pendingId], foreignColumns: [deployments.projectId, deployments.id] }),
]);

export const releaseAction = pgEnum('release_action', ['deploy', 'promote', 'rollback', 'resume']);

export const productionReleases = pgTable('production_releases', {
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  revision: integer('revision').notNull(),
  action: releaseAction('action').notNull(),
  actorId: text('actor_id').references(() => user.id, { onDelete: 'set null' }),
  previousId: uuid('previous_id'),
  deploymentId: uuid('deployment_id').notNull(),
  autoAssign: boolean('auto_assign').notNull(),
  createdAt: createdAt(),
}, table => [
  primaryKey({ columns: [table.projectId, table.revision] }),
  foreignKey({ columns: [table.projectId, table.deploymentId], foreignColumns: [deployments.projectId, deployments.id] }),
  foreignKey({ columns: [table.projectId, table.previousId], foreignColumns: [deployments.projectId, deployments.id] }),
  index('production_releases_deployment').on(table.deploymentId),
]);

export const deploymentEvents = pgTable('deployment_events', {
  deploymentId: uuid('deployment_id').notNull().references(() => deployments.id, { onDelete: 'cascade' }),
  sequence: bigint('sequence', { mode: 'number' }).generatedAlwaysAsIdentity(),
  status: deploymentStatus('status').notNull(),
  message: text('message'),
  createdAt: createdAt(),
}, table => [primaryKey({ columns: [table.deploymentId, table.sequence] })]);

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
