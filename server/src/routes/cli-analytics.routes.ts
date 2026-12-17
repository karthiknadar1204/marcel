import { Hono } from 'hono';
import { z } from 'zod';
import { analyticsReport, query, report } from '../analytics/cli-reports';
import { analyticsDb } from '../analytics/database';
import type { Site } from '../analytics/env';
import { create, createSite } from '../analytics/registration';
import { body, requireScope, type CliEnv } from '../middleware/cli';
import { productionState } from '../repositories/production';
import { cliProject } from '../services/cli-project';

export const cliAnalytics = new Hono<CliEnv, {}, '/:id/analytics'>();
cliAnalytics.use('*', requireScope('analytics:read'));

function siteFor(userId: string, projectId: string, environment: Site['environment']) {
  return analyticsDb.prepare('SELECT * FROM analytics_sites WHERE owner_id = ? AND project_id = ? AND environment = ?')
    .bind(userId, projectId, environment).first<Site>();
}

function settings({ id, domain, environment, timezone, currency, installed_at }: Site) {
  return { id, domain, environment, timezone, currency, installedAt: installed_at };
}

const target = z.strictObject({ env: create.shape.environment.default('production') });

cliAnalytics.get('/setup', requireScope('projects:read'), async c => {
  const input = target.safeParse(c.req.query());
  if (!input.success) return c.json({ error: 'Choose production or preview.' }, 400);
  const project = await cliProject(c.get('userId'), c.req.param('id'));
  const site = await siteFor(c.get('userId'), project.id, input.data.env);
  const domain = input.data.env === 'production' ? new URL((await productionState(project)).url).hostname : null;
  return c.json({ project, domain, site: site && settings(site), origin: process.env.MARCEL_ANALYTICS_ORIGIN ?? null });
});

cliAnalytics.post('/setup', requireScope('projects:read'), requireScope('analytics:write'), async c => {
  const input = await body(c, create.omit({ name: true }).strict());
  if (input.environment === 'production' && !c.get('credential').scopes.includes('deployments:production')) {
    return c.json({ error: 'Production analytics require deployments:production.' }, 403);
  }
  const project = await cliProject(c.get('userId'), c.req.param('id'));
  const site = await createSite(project.id, c.get('userId'), { ...input, name: project.name });
  if (!site) return c.json({ error: 'Analytics already exists. Repeat setup to reuse the site.' }, 409);
  return c.json(settings(site), 201);
});

cliAnalytics.get('/verify', async c => {
  const input = target.safeParse(c.req.query());
  if (!input.success) return c.json({ error: 'Choose production or preview.' }, 400);
  const site = await siteFor(c.get('userId'), c.req.param('id'), input.data.env);
  if (!site) return c.json({ site: null, lastPageview: null });
  const last = await analyticsDb.prepare("SELECT MAX(ts) AS ts FROM analytics_events WHERE site_id = ? AND type = 'pageview'")
    .bind(site.id).first<{ts: number | null}>();
  return c.json({ site: settings(site), lastPageview: last?.ts ?? null });
});

cliAnalytics.get('/:report', async c => {
  const name = report.safeParse(c.req.param('report'));
  if (!name.success) return c.json({ error: 'Unknown analytics report.' }, 404);
  const revenue = c.get('credential').scopes.includes('revenue:read');
  if (name.data === 'revenue' && !revenue) return c.json({ error: 'Permission required: revenue:read' }, 403);
  const input = query.safeParse(c.req.query());
  if (!input.success) return c.json({ error: 'Check the environment, period, limits or inclusive date range.' }, 400);
  const site = await siteFor(c.get('userId'), c.req.param('id'), input.data.env);
  if (!site) return c.json({ error: 'Run marcel analytics setup for this environment first.' }, 404);
  return c.json(await analyticsReport(site, name.data, input.data, revenue));
});
