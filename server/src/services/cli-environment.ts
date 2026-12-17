import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../config/db';
import { ServiceError } from '../errors/service-error';
import { projects, projectVariables } from '../models';
import { lockProject } from '../repositories/project';
import { variable } from '../validators/project';
import { encryptVariables } from './project';

export const environmentChange = z.strictObject({
  action: z.enum(['add', 'set', 'remove']),
  target: variable.shape.target,
  revision: z.iso.datetime(),
  dryRun: z.boolean(),
  entries: z.array(variable.omit({ target: true })).min(1).max(200),
}).refine(({ entries }) => new Set(entries.map(entry => entry.key)).size === entries.length)
  .refine(({ entries, dryRun, action }) => entries.every(entry =>
    dryRun || action === 'remove' ? entry.value === undefined : entry.value !== undefined && !entry.value.includes('\0')));

type Change = z.infer<typeof environmentChange>;
type Stored = typeof projectVariables.$inferSelect;

export async function readEnvironment(userId: string, projectId: string) {
  const rows = await db.select({
    name: projects.name, revision: projects.updatedAt,
    variable: { key: projectVariables.key, target: projectVariables.target },
  }).from(projects).leftJoin(projectVariables, eq(projectVariables.projectId, projects.id))
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .orderBy(projectVariables.key, projectVariables.target);
  if (!rows.length) throw new ServiceError(404, 'Project not found.');
  return { projectId, name: rows[0].name, revision: rows[0].revision, variables: rows.flatMap(row => row.variable ?? []) };
}

function planChanges(rows: Stored[], input: Change) {
  const keys = new Set(input.entries.map(entry => entry.key));
  const kept: Stored[] = [];
  const existing = new Set<string>();
  for (const row of rows) {
    if (!keys.has(row.key)) continue;
    if (input.target !== 'both' && row.target !== 'both' && row.target !== input.target) {
      kept.push(row);
      continue;
    }
    existing.add(row.key);
    if (row.target === 'both' && input.target !== 'both') {
      kept.push({ ...row, target: input.target === 'preview' ? 'production' : 'preview' });
    }
  }
  const changes = input.entries.map(({ key }) => {
    if (input.action === 'add' && existing.has(key)) throw new ServiceError(409, key + ' already exists. Use set or import --force.');
    if (input.action === 'remove' && !existing.has(key)) throw new ServiceError(404, key + ' is not set for ' + input.target + '.');
    const action = input.action === 'remove' ? 'remove' : existing.has(key) ? 'update' : 'add';
    return { key, action };
  });
  const untouched = rows.filter(row => !keys.has(row.key)).length;
  if (untouched + kept.length + (input.action === 'remove' ? 0 : keys.size) > 200) {
    throw new ServiceError(422, 'A project can have at most 200 variable entries.');
  }
  return { kept, changes };
}

export function updateEnvironment(userId: string, projectId: string, input: Change) {
  return db.transaction(async tx => {
    const project = await lockProject(tx, userId, projectId);
    if (project.updatedAt.toISOString() !== input.revision) {
      throw new ServiceError(409, 'Project changed. Review marcel env list and retry.');
    }
    const rows = await tx.select().from(projectVariables).where(eq(projectVariables.projectId, projectId));
    const { kept, changes } = planChanges(rows, input);
    const result = { projectId, name: project.name, dryRun: input.dryRun, target: input.target, changes };
    if (input.dryRun) return result;
    const values = input.action === 'remove' ? [] : await encryptVariables(
      input.entries.map(entry => ({ ...entry, target: input.target })),
    );
    const insert = [...kept, ...values.map(row => ({ ...row, projectId, encryptedValue: row.encryptedValue! }))];
    await tx.delete(projectVariables).where(and(eq(projectVariables.projectId, projectId),
      inArray(projectVariables.key, changes.map(change => change.key))));
    if (insert.length) await tx.insert(projectVariables).values(insert);
    await tx.update(projects).set({ updatedAt: sql`greatest(clock_timestamp(), ${projects.updatedAt} + interval '1 millisecond')` })
      .where(eq(projects.id, projectId));
    return result;
  });
}
