import type { Handler } from 'hono';
import { ServiceError } from '../errors/service-error';
import type { CliEnv } from '../middleware/cli';
import { findDeployment } from '../repositories/deployment';
import { findProjectName } from '../repositories/project';
import { runtimeMetrics, runtimeRecords } from '../repositories/runtime';
import { metricsQuery, recordsQuery } from '../validators/runtime';

type ProjectHandler = Handler<CliEnv, '/:id'>;

async function checkTarget(user: string, id: string, deployment: string | undefined) {
  if (!deployment) {
    if (!await findProjectName(user, id)) throw new ServiceError(404, 'Project not found.');
    return;
  }
  if (!await findDeployment(user, id, deployment)) throw new ServiceError(404, 'Deployment not found.');
}

export function records(traces: boolean): ProjectHandler {
  return async c => {
    const query = recordsQuery.safeParse(c.req.query());
    if (!query.success) return c.json({ error: 'Invalid request filters.' }, 400);
    const user = c.get('userId');
    const id = c.req.param('id');
    await checkTarget(user, id, query.data.deployment);
    return c.json(await runtimeRecords(user, id, query.data, traces));
  };
}

export const metrics: ProjectHandler = async c => {
  const query = metricsQuery.safeParse(c.req.query());
  if (!query.success) return c.json({ error: 'Invalid metric filters.' }, 400);
  const user = c.get('userId');
  const id = c.req.param('id');
  const { deployment, compare } = query.data;
  if (compare && (!deployment || compare === deployment)) {
    return c.json({ error: 'Compare two different deployment IDs.' }, 400);
  }
  await Promise.all([checkTarget(user, id, deployment), compare && checkTarget(user, id, compare)]);
  const end = Date.now();
  const [current, comparison] = await Promise.all([
    runtimeMetrics(user, id, query.data, end),
    compare ? runtimeMetrics(user, id, { ...query.data, deployment: compare }, end) : undefined,
  ]);
  return c.json({ ...current, comparison });
};
