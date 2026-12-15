import { and, eq } from 'drizzle-orm';
import { previewDb } from '../config/db';
import { buildJobs, deployments, productionRoutes } from '../models';

export async function findRelease(host: string, production: boolean) {
  const [release] = production
    ? await previewDb.select({ id: deployments.id, status: deployments.status }).from(productionRoutes)
      .innerJoin(deployments, eq(productionRoutes.currentId, deployments.id))
      .where(and(eq(productionRoutes.host, host), eq(deployments.environment, 'production')))
    : await previewDb.select({
      id: deployments.id, status: deployments.status, token: buildJobs.leaseToken,
    }).from(deployments).innerJoin(buildJobs, eq(buildJobs.deploymentId, deployments.id))
      .where(eq(deployments.previewHost, host));
  return release;
}
