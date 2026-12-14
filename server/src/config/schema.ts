import { sql } from 'drizzle-orm';
import { bigint, boolean, index, jsonb, pgEnum, pgSequence, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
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
