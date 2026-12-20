import app from './app';
import { scheduleDomainChecks } from './workers/domain-checks';
import { resumeProjectDeletions } from './workers/project-deletions';

scheduleDomainChecks();
void resumeProjectDeletions();

export default {
  hostname: '0.0.0.0',
  port: Number(process.env.PORT ?? 3004),
  idleTimeout: 30,
  fetch: app.fetch,
};
