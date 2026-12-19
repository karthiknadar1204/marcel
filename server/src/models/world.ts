import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type { StudioGuide, Furniture, PlayerPose, PlayerProfile, WorldProgress } from '../validators/world';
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
  slot: integer('slot').unique(),
  guestKey: text('guest_key'),
  ownerId: text('owner_id').references(() => user.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id').unique().references(() => projects.id, { onDelete: 'cascade' }),
  url: text('url').unique(),
  submittedUrl: text('submitted_url'),
  token: uuid('token').notNull().defaultRandom(),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  name: text('name').notNull(),
  description: text('description').notNull(),
  category: text('category').notNull(),
  color: text('color').notNull(),
  banner: text('banner'),
  guide: jsonb('guide').$type<StudioGuide>(),
  furniture: jsonb('furniture').$type<Furniture[]>(),
  votes: integer('votes').notNull().default(0),
  lastVoteAt: timestamp('last_vote_at', { withTimezone: true }),
  visits: integer('visits').notNull().default(0),
  clicks: integer('clicks').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, table => [
  check('world_studio_owner', sql`num_nonnulls(${table.ownerId}, ${table.guestKey}) = 1`),
  check('world_studio_source', sql`num_nonnulls(${table.projectId}, ${table.url}) = 1`),
  check('world_studio_weekly_limit', sql`${table.slot} < 100`),
  check('world_studio_slot', sql`${table.slot} >= 0`),
  index('world_studios_owner').on(table.ownerId),
  index('world_studios_guest').on(table.guestKey),
  index('world_studios_queue').on(table.createdAt, table.slug).where(sql`${table.slot} is null`),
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


export const worldVotes = pgTable('world_votes', {
  slug: text('slug').notNull().references(() => worldStudios.slug, { onDelete: 'cascade' }),
  voter: text('voter').notNull(),
  createdAt: createdAt(),
}, table => [primaryKey({ columns: [table.slug, table.voter] })]);

export type Standing = {
  slug: string;
  name: string;
  url: string;
  color: string;
  category: string;
  rank: number;
  votes: number;
  visits: number;
  clicks: number;
};

export const worldWeeks = pgTable('world_weeks', {
  startsAt: timestamp('starts_at', { withTimezone: true }).primaryKey(),
  standings: jsonb('standings').$type<Standing[]>(),
  banner: text('banner'),
});

export const worldDesigns = pgTable('world_designs', {
  slug: text('slug').primaryKey(),
  ownerId: text('owner_id').references(() => user.id, { onDelete: 'cascade' }),
  guestKey: text('guest_key'),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
  design: jsonb('design').$type<Omit<Standing, 'rank'> & { rank: number | null; description: string; guide?: StudioGuide | null; furniture: Furniture[] | null }>().notNull(),
  banner: text('banner'),
  savedAt: timestamp('saved_at', { withTimezone: true }).defaultNow().notNull(),
}, table => [
  check('world_design_owner', sql`num_nonnulls(${table.ownerId}, ${table.guestKey}) = 1`),
  index('world_designs_owner').on(table.ownerId),
  index('world_designs_guest').on(table.guestKey),
  index('world_designs_project').on(table.projectId),
]);
