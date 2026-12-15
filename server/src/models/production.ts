import { boolean, foreignKey, index, integer, pgEnum, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { createdAt } from './columns';
import { deployments } from './deployment';
import { projects } from './project';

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

export const branchRoutes = pgTable('branch_routes', {
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  branch: text('branch').notNull(),
  pullRequest: integer('pull_request'),
  deploymentId: uuid('deployment_id').notNull(),
  host: text('host'),
}, table => [
  primaryKey({ columns: [table.projectId, table.branch] }),
  foreignKey({ columns: [table.projectId, table.deploymentId], foreignColumns: [deployments.projectId, deployments.id] }),
]);

export const productionReleases = pgTable('production_releases', {
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  revision: integer('revision').notNull(),
  action: releaseAction('action').notNull(),
  reason: text('reason'),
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
