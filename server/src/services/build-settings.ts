import { eq, sql } from 'drizzle-orm';
import { db } from '../config/db';
import { ServiceError } from '../errors/service-error';
import { projects } from '../models';
import { lockProject } from '../repositories/project';
import type { SettingsRequest } from '../validators/build';

export function saveBuildSettings(userId: string, projectId: string, input: SettingsRequest) {
  return db.transaction(async tx => {
    const project = await lockProject(tx, userId, projectId);
    if (input.action === 'clear') {
      await tx.update(projects).set({ cacheId: crypto.randomUUID() }).where(eq(projects.id, projectId));
      return;
    }
    if (project.updatedAt.toISOString() !== input.updatedAt) {
      throw new ServiceError(409, 'Project settings changed. Refresh before saving.');
    }
    await tx.update(projects).set({ buildSettings: input.settings, updatedAt: sql`now()` }).where(eq(projects.id, projectId));
  });
}
