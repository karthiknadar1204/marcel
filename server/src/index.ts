import app from './app';
import { scheduleDomainChecks } from './workers/domain-checks';

scheduleDomainChecks();

export default {
  port: 3004,
  idleTimeout: 30,
  fetch: app.fetch,
};
