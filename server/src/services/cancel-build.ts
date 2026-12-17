import { ECSClient, StopTaskCommand } from '@aws-sdk/client-ecs';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../config/db';
import { ServiceError } from '../errors/service-error';
import { awsConfig } from '../integrations/aws/build-stack';
import { notifyBuild } from '../integrations/aws/deployment-queue';
import { reportDeployment } from '../integrations/github/status';
import { buildJobs, deployments, projects } from '../models';
import { recordEvent } from '../repositories/deployment-events';
import { waitingBuilds } from '../repositories/orchestration';
import { clearPending } from '../repositories/production';

export function validateCancellation(status: string) {
  if (!['queued', 'preparing', 'building', 'canceled'].includes(status)) {
    throw new ServiceError(409, 'This build has already finished.');
  }
}

export async function cancelBuild(userId: string, projectId: string, deploymentId: string) {
  await db.transaction(async tx => {
    const [row] = await tx.select({ status: deployments.status, task: buildJobs.taskArn })
      .from(deployments).innerJoin(projects, eq(projects.id, deployments.projectId))
      .innerJoin(buildJobs, eq(buildJobs.deploymentId, deployments.id))
      .where(and(eq(projects.userId, userId), eq(projects.id, projectId), eq(deployments.id, deploymentId)))
      .for('update');
    if (!row) throw new ServiceError(404, 'Deployment not found.');
    if (row.status === 'canceled') return;
    validateCancellation(row.status);
    if (row.task) {
      const cluster = row.task.split('/')[1];
      await new ECSClient(awsConfig).send(new StopTaskCommand({
        cluster, task: row.task, reason: 'Canceled by the workspace owner',
      }));
    }
    await tx.update(buildJobs).set({
      status: 'canceled', variables: [], leaseExpiresAt: null, leaseToken: null, updatedAt: sql`now()`,
      buildFinishedAt: row.status === 'building' ? sql`now()` : null,
    }).where(eq(buildJobs.deploymentId, deploymentId));
    await tx.update(deployments).set({ status: 'canceled', finishedAt: sql`now()` })
      .where(eq(deployments.id, deploymentId));
    await clearPending(tx, projectId, deploymentId);
    await recordEvent(tx, { deploymentId, status: 'canceled', message: 'Canceled by the workspace owner.' });
  });
  await reportDeployment(deploymentId).catch(() => console.warn('GitHub status awaiting retry', deploymentId));
  const waiting = await waitingBuilds();
  await Promise.all(waiting.map(row => notifyBuild(row.id)));
}
