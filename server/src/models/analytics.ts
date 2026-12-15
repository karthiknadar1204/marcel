import { bigint, bigserial, doublePrecision, index, integer, pgTable, primaryKey, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { projects } from './project';

const site = () => text('site_id').notNull().references(() => analyticsSites.id, { onDelete: 'cascade' });
const epoch = (name: string) => bigint(name, { mode: 'number' });

export const analyticsSites = pgTable('analytics_sites', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  domain: text('domain').notNull(),
  timezone: text('timezone').notNull().default('UTC'),
  currency: text('currency').notNull().default('USD'),
  apiKey: text('api_key').notNull(),
  dodoWebhookSecret: text('dodo_webhook_secret'),
  createdAt: epoch('created_at').notNull(),
  ownerId: text('owner_id'),
  dodoProductIds: text('dodo_product_ids'),
  stripeWebhookSecret: text('stripe_webhook_secret'),
  polarWebhookSecret: text('polar_webhook_secret'),
  polarProductIds: text('polar_product_ids'),
  razorpayWebhookSecret: text('razorpay_webhook_secret'),
  razorpayFilterIds: text('razorpay_filter_ids'),
  shareToken: text('share_token'),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }).notNull(),
  environment: text('environment').notNull(),
  keyHash: text('key_hash').notNull(),
  verified: text('verified').notNull().default('{}'),
  installedAt: epoch('installed_at'),
}, table => [
  uniqueIndex('analytics_sites_projectid_environment').on(table.projectId, table.environment),
  uniqueIndex('analytics_sites_sharetoken').on(table.shareToken),
  uniqueIndex('analytics_sites_keyhash').on(table.keyHash),
  index('analytics_sites_ownerid').on(table.ownerId),
]);

export const analyticsVisitors = pgTable('analytics_visitors', {
  siteId: site(),
  id: text('id').notNull(),
  firstSeen: epoch('first_seen').notNull(),
  userId: text('user_id'),
  name: text('name'),
  email: text('email'),
}, table => [
  primaryKey({ columns: [table.siteId, table.id] }),
  index('analytics_visitors_id').on(table.id),
]);

export const analyticsSessions = pgTable('analytics_sessions', {
  siteId: site(),
  id: text('id').notNull(),
  visitorId: text('visitor_id').notNull(),
  startedAt: epoch('started_at').notNull(),
  lastSeenAt: epoch('last_seen_at').notNull(),
  duration: integer('duration').notNull().default(0),
  pageviews: integer('pageviews').notNull().default(0),
  goals: integer('goals').notNull().default(0),
  hostname: text('hostname'),
  entryPage: text('entry_page'),
  exitPage: text('exit_page'),
  referrer: text('referrer'),
  referrerDomain: text('referrer_domain'),
  source: text('source').notNull(),
  channel: text('channel').notNull(),
  utmSource: text('utm_source'),
  utmMedium: text('utm_medium'),
  utmCampaign: text('utm_campaign'),
  utmTerm: text('utm_term'),
  utmContent: text('utm_content'),
  ref: text('ref'),
  country: text('country'),
  region: text('region'),
  city: text('city'),
  browser: text('browser'),
  os: text('os'),
  device: text('device'),
  lat: doublePrecision('lat'),
  lon: doublePrecision('lon'),
}, table => [
  primaryKey({ columns: [table.siteId, table.id] }),
  index('analytics_sessions_siteid_startedat').on(table.siteId, table.startedAt),
  index('analytics_sessions_siteid_visitorid_startedat').on(table.siteId, table.visitorId, table.startedAt),
  index('analytics_sessions_siteid_lastseenat').on(table.siteId, table.lastSeenAt),
]);

export const analyticsEvents = pgTable('analytics_events', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  siteId: site(),
  sessionId: text('session_id').notNull(),
  visitorId: text('visitor_id').notNull(),
  ts: epoch('ts').notNull(),
  type: text('type').notNull(),
  name: text('name'),
  path: text('path'),
  props: text('props'),
}, table => [
  index('analytics_events_siteid_ts').on(table.siteId, table.ts),
  index('analytics_events_siteid_sessionid').on(table.siteId, table.sessionId),
  index('analytics_events_siteid_visitorid_ts').on(table.siteId, table.visitorId, table.ts),
]);

export const analyticsPayments = pgTable('analytics_payments', {
  id: text('id').notNull(),
  siteId: site(),
  provider: text('provider').notNull(),
  ts: epoch('ts').notNull(),
  amount: epoch('amount').notNull(),
  kind: text('kind').notNull().default('payment'),
  currency: text('currency').notNull(),
  visitorId: text('visitor_id'),
  sessionId: text('session_id'),
  customerId: text('customer_id'),
  email: text('email'),
  name: text('name'),
  renewal: integer('renewal').notNull().default(0),
  matchedBy: text('matched_by'),
  subscriptionId: text('subscription_id'),
  checkoutId: text('checkout_id'),
  productId: text('product_id'),
  originalAmount: epoch('original_amount'),
  originalCurrency: text('original_currency'),
}, table => [
  primaryKey({ columns: [table.siteId, table.id] }),
  index('analytics_payments_siteid_ts').on(table.siteId, table.ts),
  index('analytics_payments_siteid_customerid').on(table.siteId, table.customerId),
  index('analytics_payments_siteid_visitorid').on(table.siteId, table.visitorId),
  index('analytics_payments_siteid_checkoutid').on(table.siteId, table.checkoutId),
]);

export const analyticsFunnels = pgTable('analytics_funnels', {
  id: text('id').primaryKey(),
  siteId: site(),
  name: text('name').notNull(),
  steps: text('steps').notNull(),
  createdAt: epoch('created_at').notNull(),
}, table => [
  index('analytics_funnels_siteid').on(table.siteId),
]);

export const analyticsPaymentClaims = pgTable('analytics_payment_claims', {
  siteId: site(),
  paymentId: text('payment_id').notNull(),
  visitorId: text('visitor_id').notNull(),
  ts: epoch('ts').notNull(),
}, table => [
  primaryKey({ columns: [table.siteId, table.paymentId] }),
]);

export const analyticsDodoProducts = pgTable('analytics_dodo_products', {
  productId: text('product_id').notNull(),
  siteId: site(),
}, table => [
  primaryKey({ columns: [table.productId, table.siteId] }),
  index('analytics_dodo_products_siteid').on(table.siteId),
]);

export const analyticsPendingPayments = pgTable('analytics_pending_payments', {
  siteId: site(),
  paymentId: text('payment_id').notNull(),
  productId: text('product_id'),
  ts: epoch('ts').notNull(),
  payload: text('payload').notNull(),
}, table => [
  primaryKey({ columns: [table.siteId, table.paymentId] }),
  index('analytics_pending_payments_siteid').on(table.siteId),
]);

export const analyticsFxRates = pgTable('analytics_fx_rates', {
  day: text('day').notNull(),
  base: text('base').notNull(),
  quote: text('quote').notNull(),
  rate: doublePrecision('rate').notNull(),
}, table => [
  primaryKey({ columns: [table.day, table.base, table.quote] }),
]);

export const analyticsPolarRefunds = pgTable('analytics_polar_refunds', {
  siteId: site(),
  orderId: text('order_id').notNull(),
  amount: epoch('amount').notNull(),
  ts: epoch('ts').notNull(),
  fromWebhook: integer('from_webhook').notNull(),
}, table => [
  primaryKey({ columns: [table.siteId, table.orderId, table.amount] }),
]);

export const analyticsSalts = pgTable('analytics_salts', {
  day: text('day').primaryKey(),
  salt: text('salt').notNull(),
});

export const analyticsBotHits = pgTable('analytics_bot_hits', {
  siteId: site(),
  slot: epoch('slot').notNull(),
  bot: text('bot').notNull(),
  hostname: text('hostname').notNull(),
  path: text('path').notNull(),
  category: text('category').notNull(),
  requests: integer('requests').notNull(),
  lastSeen: epoch('last_seen').notNull(),
}, table => [
  primaryKey({ columns: [table.siteId, table.slot, table.bot, table.hostname, table.path] }),
]);

export const analyticsChartNotes = pgTable('analytics_chart_notes', {
  id: text('id').primaryKey(),
  siteId: site(),
  ts: epoch('ts').notNull(),
  text: text('text').notNull(),
  icon: text('icon'),
  url: text('url'),
  createdAt: epoch('created_at').notNull(),
}, table => [
  index('analytics_chart_notes_siteid_ts').on(table.siteId, table.ts),
]);

export const analyticsApiTokens = pgTable('analytics_api_tokens', {
  hash: text('hash').primaryKey(),
  kind: text('kind').notNull(),
  subject: text('subject').notNull().references(() => analyticsSites.id, { onDelete: 'cascade' }),
  grantId: text('grant_id').notNull(),
  name: text('name').notNull(),
  clientId: text('client_id'),
  createdAt: epoch('created_at').notNull(),
  expiresAt: epoch('expires_at'),
  lastUsedAt: epoch('last_used_at'),
}, table => [
  index('analytics_api_tokens_subject_grantid').on(table.subject, table.grantId),
]);

export const analyticsOauthCodes = pgTable('analytics_oauth_codes', {
  hash: text('hash').primaryKey(),
  clientId: text('client_id').notNull(),
  subject: text('subject').notNull().references(() => analyticsSites.id, { onDelete: 'cascade' }),
  redirectUri: text('redirect_uri').notNull(),
  codeChallenge: text('code_challenge').notNull(),
  expiresAt: epoch('expires_at').notNull(),
}, table => [
  index('analytics_oauth_codes_subject').on(table.subject),
]);

export const analyticsOauthClients = pgTable('analytics_oauth_clients', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  redirectUris: text('redirect_uris').notNull(),
  createdAt: epoch('created_at').notNull(),
});

export const analyticsPushSubscriptions = pgTable('analytics_push_subscriptions', {
  id: text('id').primaryKey(),
  siteId: site(),
  endpoint: text('endpoint').notNull(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  label: text('label'),
  events: text('events').notNull().default('payment,renewal'),
  mutedSites: text('muted_sites'),
  createdAt: epoch('created_at').notNull(),
  lastOkAt: epoch('last_ok_at'),
  failures: integer('failures').notNull().default(0),
}, table => [
  uniqueIndex('analytics_push_subscriptions_siteid_endpoint').on(table.siteId, table.endpoint),
]);

export const analyticsPushKeys = pgTable('analytics_push_keys', {
  id: integer('id').primaryKey(),
  publicKey: text('public_key').notNull(),
  privateJwk: text('private_jwk').notNull(),
});

export const analyticsPushOutbox = pgTable('analytics_push_outbox', {
  paymentId: text('payment_id').notNull(),
  siteId: site(),
  createdAt: epoch('created_at').notNull(),
}, table => [
  primaryKey({ columns: [table.siteId, table.paymentId] }),
]);
