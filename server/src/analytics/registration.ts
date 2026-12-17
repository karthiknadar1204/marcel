import { z } from 'zod';
import { analyticsDb as db } from './database';
import { encrypt, type Site } from './env';
import { randomId, sha256Hex } from './lib/crypto';

function cleanDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[/?#].*$/, '');
}

function validTimezone(tz: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const hostname = z.string().max(2048).transform(cleanDomain)
  .transform(domain => domain.replace(/:\d+$/, ''))
  .refine(domain => domain === 'localhost' || z.hostname().safeParse(domain).success);
export const fields = z.object({
  name: z.string().trim().min(1).max(100),
  domain: hostname,
  timezone: z.string().refine(validTimezone),
  currency: z.string().regex(/^[a-z]{3}$/i).transform(code => code.toUpperCase()),
});
export const create = fields.extend({environment: z.enum(['production','preview'])});

export async function createSite(projectId: string, userId: string, input: z.infer<typeof create>) {
  const {name, domain, environment, timezone, currency} = input;
  const key = 'ml_' + randomId(24);
  return db.prepare(`INSERT INTO analytics_sites
    (id, project_id, owner_id, name, domain, environment, timezone, currency, api_key, key_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (project_id, environment) DO NOTHING RETURNING *`)
    .bind(randomId(12), projectId, userId, name, domain, environment,
      timezone, currency, await encrypt(key), await sha256Hex(key), Date.now()).first<Site>();
}
