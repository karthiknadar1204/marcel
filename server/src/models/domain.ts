import { sql } from 'drizzle-orm';
import { boolean, index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAt } from './columns';
import { projects } from './project';

export const domains = pgTable('project_domains', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  hostname: text('hostname').notNull(),
  token: uuid('token').notNull().defaultRandom(),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  target: text('target'),
  tenantId: text('tenant_id'),
  validationUrl: text('validation_url'),
  validationRedirect: text('validation_redirect'),
  mode: text('mode').$type<'cloudfront' | 'self-hosted'>().notNull(),
  tls: text('tls').notNull().default('pending'),
  routing: boolean('routing').notNull().default(false),
  primary: boolean('is_primary').notNull().default(false),
  redirect: boolean('redirect').notNull().default(false),
  removing: boolean('removing').notNull().default(false),
  createdAt: createdAt(),
}, table => [
  uniqueIndex('project_domain_name').on(table.projectId, table.hostname),
  uniqueIndex('verified_domain').on(table.hostname).where(sql`${table.verifiedAt} is not null`),
  uniqueIndex('primary_domain').on(table.projectId).where(sql`${table.primary}`),
  index('domain_checks').on(table.projectId, table.createdAt),
]);
