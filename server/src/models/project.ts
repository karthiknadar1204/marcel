import type { BuildSettings } from '../validators/build';
import { sql } from 'drizzle-orm';
import { bigint, boolean, index, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type { ProjectRevision } from '../types/project';
import { user } from './auth';
import { createdAt, updatedAt } from './columns';

export const projects = pgTable('projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  githubAccountId: text('github_account_id').notNull(),
  githubInstallationId: bigint('github_installation_id', { mode: 'number' }),
  manualInstallationId: bigint('manual_installation_id', { mode: 'number' }),
  repositoryId: bigint('repository_id', { mode: 'number' }).notNull(),
  repository: text('repository').notNull(),
  private: boolean('private').notNull(),
  branch: text('branch').notNull(),
  root: text('root').notNull(),
  buildSettings: jsonb('build_settings').$type<BuildSettings>(),
  cacheId: uuid('cache_id').defaultRandom().notNull(),
  source: jsonb('source').$type<ProjectRevision>(),
  deletionRequestedAt: timestamp('deletion_requested_at', { withTimezone: true }),
  deletionError: text('deletion_error'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, table => [
  uniqueIndex('projects_owner_name').on(table.userId, sql`lower(${table.name})`),
  uniqueIndex('projects_owner_source').on(table.userId, table.repositoryId, table.root),
  index('projects_github_source').on(table.githubInstallationId, table.repositoryId),
  index('pending_project_deletions').on(table.deletionRequestedAt).where(sql`${table.deletionRequestedAt} is not null`),
]);

export const variableTarget = pgEnum('variable_target', ['both', 'production', 'preview']);

export const projectVariables = pgTable('project_variables', {
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  target: variableTarget('target').notNull(),
  encryptedValue: text('encrypted_value').notNull(),
}, table => [primaryKey({ columns: [table.projectId, table.key, table.target] })]);
