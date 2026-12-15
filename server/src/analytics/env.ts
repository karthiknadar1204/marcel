import { symmetricEncrypt, symmetricDecrypt } from 'better-auth/crypto';
import type { SessionEnv } from '../middleware/session';
import type { AnalyticsDatabase, analyticsEnv } from './database';

export type Site = {
  id: string;
  name: string;
  domain: string;
  project_id: string;
  environment: 'production' | 'preview';
  timezone: string;
  currency: string;
  api_key: string;
  created_at: number;
  owner_id: string;
  dodo_product_ids: string | null;
  polar_product_ids: string | null;
  razorpay_filter_ids: string | null;
  share_token: string | null;
  installed_at: number | null;
  verified: string;
} & Record<Secret, string | null>;

export const providers = ['stripe','dodo','razorpay','polar'] as const;
export type Provider = typeof providers[number];
export type Secret = `${Provider}_webhook_secret`;
export type AppEnv = { Variables: SessionEnv['Variables'] & {site: Site} };
export type Env = typeof analyticsEnv;

function key() {
  const value = process.env.PROJECT_ENCRYPTION_KEY;
  if (!value) throw new Error('Project encryption unavailable');
  return value;
}
export const encrypt = (data: string) => symmetricEncrypt({key: key(), data});
export const decrypt = (data: string) => symmetricDecrypt({key: key(), data});

export function getSite(db: AnalyticsDatabase, id: string) {
  return db.prepare('SELECT * FROM analytics_sites WHERE id = ?').bind(id).first<Site>();
}

export async function webhookSite(db: AnalyticsDatabase, id: string, provider: Provider) {
  const site = await getSite(db, id);
  const field: Secret = `${provider}_webhook_secret`;
  if (site?.[field]) site[field] = await decrypt(site[field]);
  return site;
}
