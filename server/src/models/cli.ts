import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { createdAt } from './columns';
import { projects } from './project';

export type DeviceGrant = 'approve' | 'production' | 'domains' | 'production-domains';

export const cliDevices = pgTable('cli_devices', {
  digest: text('digest').primaryKey(),
  codeDigest: text('code_digest').notNull().unique(),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  decision: text('decision').$type<DeviceGrant | 'deny' | `${DeviceGrant}:${string}`>(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, table => [index('cli_devices_expiry').on(table.expiresAt)]);

export const cliTokens = pgTable('cli_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  digest: text('digest').notNull().unique(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  scopes: text('scopes').array().notNull(),
  createdAt: createdAt(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, table => [index('cli_tokens_user').on(table.userId)]);
