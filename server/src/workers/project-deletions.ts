import { pendingProjectDeletions } from '../repositories/project-deletion';
import { continueProjectDeletion } from '../services/project-deletion';

const running = new Set<string>();

async function processDeletion(id: string) {
  let delay = 15000;
  try {
    const result = await continueProjectDeletion(id);
    if (result === 'deleted') {
      running.delete(id);
      return;
    }
    if (result === 'retry') delay = 60000;
  } catch {
    console.error('Project deletion will retry', id);
    delay = 60000;
  }
  setTimeout(() => processDeletion(id), delay).unref();
}

export function scheduleProjectDeletion(id: string) {
  if (running.has(id)) return;
  running.add(id);
  void processDeletion(id);
}

export async function resumeProjectDeletions() {
  try {
    for (const { id } of await pendingProjectDeletions()) scheduleProjectDeletion(id);
  } catch {
    console.error('Could not read pending project deletions');
    setTimeout(resumeProjectDeletions, 60000).unref();
  }
}
