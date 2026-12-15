import type { Context } from 'hono';
import { auth } from '../config/auth';
import { analyticsDb } from './database';
import type { AppEnv, Env, Site } from './env';

export type User = Pick<Site,'id'>;
export const SITE_ORDER = 's.created_at';
export const subjectOf = (_env: Env, site: User) => site.id;
export const siteAccessSql = (_env: Env, site: User) => ({ sql: 's.id = ?', params: [site.id] });
export const userFromSubject = (env: Env, id: string) =>
  env.DB.prepare('SELECT id FROM analytics_sites WHERE id = ?').bind(id).first<User>();

export async function authorizedSites(c: Context<AppEnv>) {
  const session = await auth.api.getSession({headers:c.req.raw.headers});
  if (!session) return [];
  return (await analyticsDb.prepare(`SELECT s.id, s.name, s.environment FROM analytics_sites s
    JOIN projects p ON s.project_id = p.id WHERE p.user_id = ? ORDER BY s.name`)
    .bind(session.user.id).all<Pick<Site, 'id'|'name'|'environment'>>()).results;
}
