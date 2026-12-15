import app from './app';
import { worldSocket } from './services/world-live';
import { scheduleDomainChecks } from './workers/domain-checks';

scheduleDomainChecks();

export default {
  port: 3004,
  idleTimeout: 30,
  fetch: app.fetch,
  websocket: worldSocket,
};
