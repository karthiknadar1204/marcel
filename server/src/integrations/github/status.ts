import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { previewUrl } from '../../config/preview';
import { db } from '../../config/db';
import { deployments, projects } from '../../models';
import { appAuth } from './client';

export async function reportDeployment(deploymentId?: string) {
  const [row] = await db.select({ id: deployments.id, repositoryId: deployments.repositoryId,
    installationId: deployments.githubInstallationId, sha: deployments.commitSha, status: deployments.status,
    host: deployments.previewHost, project: projects.name, projectId: projects.id })
    .from(deployments).innerJoin(projects, eq(projects.id, deployments.projectId)).where(and(
      deploymentId ? eq(deployments.id, deploymentId) : undefined,
      inArray(deployments.trigger, ['push', 'pull_request']),
      sql`${deployments.reportedStatus} is distinct from ${deployments.status}`,
    )).orderBy(asc(deployments.createdAt)).limit(1);
  if (!row?.installationId) return;
  const { token } = await (await appAuth())({ type: 'installation', installationId: row.installationId,
    repositoryIds: [row.repositoryId], permissions: { statuses: 'write' } });
  const ready = row.status === 'ready';
  const state = ready ? 'success' : ['failed', 'canceled'].includes(row.status) ? 'failure' : 'pending';
  const response = await fetch(`https://api.github.com/repositories/${row.repositoryId}/statuses/${row.sha}`, {
    method: 'POST', signal: AbortSignal.timeout(10000), headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      context: 'Marcel / ' + row.project + ' ' + row.projectId.slice(0, 8), description: 'Deployment ' + row.status,
      target_url: ready && row.host ? previewUrl(row.host) : undefined, state,
    }),
  });
  if (!response.ok) throw new Error('GitHub status request failed');
  await db.update(deployments).set({ reportedStatus: row.status }).where(eq(deployments.id, row.id));
}
