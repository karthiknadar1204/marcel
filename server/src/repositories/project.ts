import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { db, type Transaction } from '../config/db';
import type { ProjectQuery } from '../validators/project';
import { activePrimary } from './production';
import { domains, productionRoutes, projects, projectVariables } from '../models';
import { ServiceError } from '../errors/service-error';
import { latestForProject } from './deployment';

const owned = (userId: string, id: string) => and(eq(projects.userId, userId), eq(projects.id, id));
const deletionFields = { deletionRequestedAt: projects.deletionRequestedAt, deletionError: projects.deletionError };
const variableFields = { key: projectVariables.key, target: projectVariables.target };

type ProjectRow = typeof projects.$inferInsert;
type VariableRow = Omit<typeof projectVariables.$inferInsert, 'projectId'>;
type VariableUpdate = Pick<VariableRow, 'key' | 'target'> & { encryptedValue: string | undefined };
type ProjectUpdate = Pick<ProjectRow, 'name' | 'root' | 'repository' | 'branch' | 'private' | 'source' | 'githubInstallationId'>;

export async function lockProject(tx: Transaction, userId: string, id: string) {
  const [project] = await tx.select().from(projects).where(owned(userId, id)).for('update');
  if (!project) throw new ServiceError(404, 'Project not found.');
  if (project.deletionRequestedAt) throw new ServiceError(409, 'This project is being deleted.');
  return project;
}

export function listOwnedProjects(userId: string, query: ProjectQuery, limit: number, offset: number) {
  const { q, sort, status } = query;
  const latest = latestForProject(1);
  return db.select({
    ...deletionFields, id: projects.id, name: projects.name, repository: projects.repository, root: projects.root,
    framework: sql<string | null>`${projects.source}->>'framework'`,
    custom: domains.hostname, host: productionRoutes.host, currentId: productionRoutes.currentId,
    latestStatus: latest.status, latestId: latest.id, environment: latest.environment,
    commitMessage: latest.commitMessage, createdAt: latest.createdAt, branch: latest.branch,
  }).from(projects)
    .leftJoin(productionRoutes, eq(productionRoutes.projectId, projects.id))
    .leftJoin(domains, activePrimary(productionRoutes.projectId))
    .leftJoinLateral(latest, sql`true`)
    .where(and(
      eq(projects.userId, userId),
      status && eq(latest.status, status),
      q ? sql`strpos(lower(concat_ws(' ', ${projects.name}, ${projects.repository}, ${productionRoutes.host}, ${domains.hostname})), lower(${q})) > 0` : undefined,
    )).orderBy(sort === 'name' ? sql`lower(${projects.name})` : desc(sql`greatest(${projects.updatedAt}, ${latest.createdAt})`), projects.id)
    .limit(limit).offset(offset);
}

export async function findProject(userId: string, id: string) {
  const [project] = await db.select({
    ...deletionFields, id: projects.id, name: projects.name, root: projects.root, githubAccountId: projects.githubAccountId,
    customDomains: sql<string[]>`array(select ${domains.hostname} from ${domains}
      where ${domains.projectId} = ${projects.id} order by ${domains.primary} desc, ${domains.hostname})`,
    repositoryId: projects.repositoryId, repository: projects.repository, branch: projects.branch, private: projects.private,
    buildSettings: projects.buildSettings, source: projects.source, updatedAt: projects.updatedAt, connected: sql<boolean>`${projects.githubInstallationId} is not null`,
  }).from(projects).where(owned(userId, id));
  return project;
}

export async function findProjectName(userId: string, id: string) {
  const [project] = await db.select({ id: projects.id, name: projects.name }).from(projects).where(owned(userId, id));
  return project;
}

export function listVariables(projectId: string) {
  return db.select(variableFields).from(projectVariables)
    .where(eq(projectVariables.projectId, projectId)).orderBy(projectVariables.key, projectVariables.target);
}

export async function insertProject(tx: Transaction, project: ProjectRow, values: VariableRow[]) {
  const { userId, repositoryId, root } = project;
  const [created] = await tx.insert(projects).values(project).onConflictDoNothing().returning();
  if (!created) {
    const [existing] = await tx.select({ id: projects.id, deleting: projects.deletionRequestedAt }).from(projects).where(and(
      eq(projects.userId, userId), eq(projects.repositoryId, repositoryId), eq(projects.root, root),
    ));
    if (existing?.deleting) throw new ServiceError(409, 'Wait for this project to finish deleting before importing it again.');
    return existing ? { id: existing.id, created: false as const } : null;
  }
  if (values.length) await tx.insert(projectVariables).values(values.map(row => ({
    ...row, projectId: created.id,
  })));
  return { project: created, created: true as const };
}

export function saveProject(userId: string, id: string, changes: ProjectUpdate, values: VariableUpdate[]) {
  return db.transaction(async tx => {
    const [project] = await tx.update(projects).set({
      ...changes, updatedAt: new Date(),
      githubInstallationId: sql`case when ${projects.manualInstallationId} is null then ${changes.githubInstallationId ?? null}::bigint end`,
      manualInstallationId: sql`case when ${projects.manualInstallationId} is not null then ${changes.githubInstallationId ?? null}::bigint end`,
    })
      .where(and(owned(userId, id), isNull(projects.deletionRequestedAt))).returning({ id: projects.id });
    if (!project) return null;
    const previous = await tx.delete(projectVariables).where(eq(projectVariables.projectId, id))
      .returning({ ...variableFields, encryptedValue: projectVariables.encryptedValue });
    const saved = new Map(previous.map(row => [`${row.key}:${row.target}`, row.encryptedValue]));
    const next = values.map(row => {
      const encryptedValue = row.encryptedValue ?? saved.get(`${row.key}:${row.target}`);
      if (!encryptedValue) throw new ServiceError(409, 'A saved variable has changed. Reload the project and try again.');
      return { ...row, projectId: id, encryptedValue };
    });
    if (next.length) await tx.insert(projectVariables).values(next);
    return project;
  });
}
