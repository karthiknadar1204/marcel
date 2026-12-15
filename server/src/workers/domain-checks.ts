import { pendingDomains } from '../repositories/domain';
import { manageDomain } from '../services/domain';

let scheduled = false;

export function scheduleDomainChecks() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(async () => {
    scheduled = false;
    try {
      const pending = await pendingDomains();
      for (const row of pending) {
        try {
          await manageDomain(row.userId, row.projectId, { action: 'check', id: row.id });
        } catch {
          console.warn('Pending domain update', row.id);
        }
      }
      if (pending.length) scheduleDomainChecks();
    } catch {
      console.warn('Could not read pending domains');
      scheduleDomainChecks();
    }
  }, 60000).unref();
}
