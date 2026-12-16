import { analyticsDb } from './database';
import { Hono, type MiddlewareHandler } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';
import { handleEvent } from './collect';
import { type AppEnv, type Provider } from './env';
import { handleDodoWebhook, handleGoalApi, handlePaymentApi, handleStripeWebhook } from './payments';
import { handlePolarWebhook } from './polar';
import { handleRazorpayWebhook } from './razorpay';
import { collectBot, MAX_BODY as BOT_MAX_BODY } from './bots';
import { flushPushAfter } from './push';
import { shareRoutes } from './share';

export const publicAnalytics = new Hono<AppEnv>();
const app = publicAnalytics;
app.use('/api/webhooks/*', bodyLimit({maxSize: 2 * 1024 * 1024}));
app.use('/api/event', bodyLimit({maxSize:8192}));
app.use('/api/v1/*', bodyLimit({maxSize:256 * 1024}));
app.use('/api/share/*', async (c,next) => {
  c.header('Cache-Control','no-store');
  await next();
});
app.route('/api/share', shareRoutes);
app.use('/api/event', cors({ origin: '*', allowMethods: ['POST', 'OPTIONS'], maxAge: 86400 }));
app.post('/api/event', handleEvent);
app.use('/api/webhooks/*', flushPushAfter);
app.use('/api/v1/payments', flushPushAfter);
const verify: MiddlewareHandler<AppEnv> = async (c,next) => {
  await next();
  if (!c.res.ok) return;
  const provider = c.req.param('provider') as Provider;
  await analyticsDb.prepare(`UPDATE analytics_sites SET verified = jsonb_set(verified::jsonb, ARRAY[?::text], to_jsonb(?::bigint))::text
    WHERE id = ? AND verified::jsonb -> ?::text IS NULL`)
    .bind(provider, Date.now(), c.req.param('siteId'),provider).run();
};
app.use('/api/webhooks/:provider/:siteId', verify);
app.post('/api/webhooks/dodo/:siteId', handleDodoWebhook);
app.post('/api/webhooks/stripe/:siteId', handleStripeWebhook);
app.post('/api/webhooks/polar/:siteId', handlePolarWebhook);
app.post('/api/webhooks/razorpay/:siteId', handleRazorpayWebhook);
app.post('/api/v1/payments', handlePaymentApi);
app.post('/api/v1/goals', handleGoalApi);
app.post('/api/v1/bots', bodyLimit({ maxSize: BOT_MAX_BODY, onError: c => c.json({ error: 'Payload too large' }, 413) }), collectBot);
