import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type { Furniture, PlayerPose, PlayerProfile, WorldProgress } from '../validators/world';
import { user } from './auth';
import { createdAt, updatedAt } from './columns';
import { projects } from './project';

export const worldPlayers = pgTable('world_players', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  profile: jsonb('profile').$type<PlayerProfile>(),
  pose: jsonb('pose').$type<PlayerPose>(),
  progress: jsonb('progress').$type<WorldProgress>(),
  saved: text('saved').array().notNull().default([]),
  updatedAt: updatedAt(),
});

export const worldStudios = pgTable('world_studios', {
  slug: text('slug').primaryKey(),
  slot: integer('slot').notNull().unique(),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id').unique().references(() => projects.id, { onDelete: 'cascade' }),
  url: text('url').unique(),
  token: uuid('token').notNull().defaultRandom(),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  name: text('name').notNull(),
  description: text('description').notNull(),
  category: text('category').notNull(),
  color: text('color').notNull(),
  banner: text('banner'),
  furniture: jsonb('furniture').$type<Furniture[]>(),
  visits: integer('visits').notNull().default(0),
  clicks: integer('clicks').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, table => [
  check('world_studio_source', sql`num_nonnulls(${table.projectId}, ${table.url}) = 1`),
  check('world_studio_slot', sql`${table.slot} >= 0`),
  index('world_studios_owner').on(table.ownerId),
  uniqueIndex('world_studios_domain').on(
    sql`regexp_replace(lower(rtrim(split_part(${table.url}, '/', 3), '.')), '^www[.]', '')`,
  ),
]);

export const worldEvents = pgTable('world_events', {
  slug: text('slug').notNull().references(() => worldStudios.slug, { onDelete: 'cascade' }),
  kind: text('kind', { enum: ['visit', 'report'] }).notNull(),
  visitor: text('visitor').notNull(),
  createdAt: createdAt(),
}, table => [
  primaryKey({ columns: [table.slug, table.kind, table.visitor] }),
  index('world_reports').on(table.createdAt).where(sql`${table.kind} = 'report'`),
]);
