import { boolean, doublePrecision, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { RuntimeLog, RuntimeSpan } from '../validators/runtime';
import { deployments } from './deployment';

export const requests = pgTable('runtime_requests', {
  projectId: uuid('project_id').notNull(),
  deploymentId: uuid('deployment_id').notNull(),
  requestId: uuid('request_id').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true, precision: 3 }).notNull(),
  method: text('method'),
  path: text('path'),
  host: text('host'),
  status: integer('status'),
  duration: doublePrecision('duration_ms'),
  invocation: doublePrecision('invocation_ms'),
  init: doublePrecision('init_ms'),
  memory: integer('memory_mb'),
  capacity: integer('capacity_mb'),
  failure: text('failure'),
  traceId: text('trace_id'),
  root: text('root_span'),
  parent: text('parent_span'),
  logs: jsonb('logs').$type<RuntimeLog[]>().notNull().default([]),
  spans: jsonb('spans').$type<RuntimeSpan[]>().notNull().default([]),
  truncated: boolean('truncated').notNull().default(false),
}, table => [
  primaryKey({ columns: [table.projectId, table.requestId] }),
  foreignKey({ columns: [table.projectId, table.deploymentId], foreignColumns: [deployments.projectId, deployments.id] }).onDelete('cascade'),
  index('runtime_recent').on(table.projectId, table.startedAt, table.requestId),
  index('runtime_deployment').on(table.projectId, table.deploymentId, table.startedAt),
  index('runtime_trace').on(table.projectId, table.traceId, table.startedAt),
  index('runtime_retention').on(table.startedAt),
]);
