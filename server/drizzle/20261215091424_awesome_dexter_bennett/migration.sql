CREATE TABLE "analytics_api_tokens" (
	"hash" text PRIMARY KEY,
	"kind" text NOT NULL,
	"subject" text NOT NULL,
	"grant_id" text NOT NULL,
	"name" text NOT NULL,
	"client_id" text,
	"created_at" bigint NOT NULL,
	"expires_at" bigint,
	"last_used_at" bigint
);
--> statement-breakpoint
CREATE TABLE "analytics_bot_hits" (
	"site_id" text,
	"slot" bigint,
	"bot" text,
	"hostname" text,
	"path" text,
	"category" text NOT NULL,
	"requests" integer NOT NULL,
	"last_seen" bigint NOT NULL,
	CONSTRAINT "analytics_bot_hits_pkey" PRIMARY KEY("site_id","slot","bot","hostname","path")
);
--> statement-breakpoint
CREATE TABLE "analytics_chart_notes" (
	"id" text PRIMARY KEY,
	"site_id" text NOT NULL,
	"ts" bigint NOT NULL,
	"text" text NOT NULL,
	"icon" text,
	"url" text,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytics_dodo_products" (
	"product_id" text,
	"site_id" text,
	CONSTRAINT "analytics_dodo_products_pkey" PRIMARY KEY("product_id","site_id")
);
--> statement-breakpoint
CREATE TABLE "analytics_events" (
	"id" bigserial PRIMARY KEY,
	"site_id" text NOT NULL,
	"session_id" text NOT NULL,
	"visitor_id" text NOT NULL,
	"ts" bigint NOT NULL,
	"type" text NOT NULL,
	"name" text,
	"path" text,
	"props" text
);
--> statement-breakpoint
CREATE TABLE "analytics_funnels" (
	"id" text PRIMARY KEY,
	"site_id" text NOT NULL,
	"name" text NOT NULL,
	"steps" text NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytics_fx_rates" (
	"day" text,
	"base" text,
	"quote" text,
	"rate" double precision NOT NULL,
	CONSTRAINT "analytics_fx_rates_pkey" PRIMARY KEY("day","base","quote")
);
--> statement-breakpoint
CREATE TABLE "analytics_oauth_clients" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"redirect_uris" text NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytics_oauth_codes" (
	"hash" text PRIMARY KEY,
	"client_id" text NOT NULL,
	"subject" text NOT NULL,
	"redirect_uri" text NOT NULL,
	"code_challenge" text NOT NULL,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytics_payment_claims" (
	"site_id" text,
	"payment_id" text,
	"visitor_id" text NOT NULL,
	"ts" bigint NOT NULL,
	CONSTRAINT "analytics_payment_claims_pkey" PRIMARY KEY("site_id","payment_id")
);
--> statement-breakpoint
CREATE TABLE "analytics_payments" (
	"id" text,
	"site_id" text,
	"provider" text NOT NULL,
	"ts" bigint NOT NULL,
	"amount" bigint NOT NULL,
	"kind" text DEFAULT 'payment' NOT NULL,
	"currency" text NOT NULL,
	"visitor_id" text,
	"session_id" text,
	"customer_id" text,
	"email" text,
	"name" text,
	"renewal" integer DEFAULT 0 NOT NULL,
	"matched_by" text,
	"subscription_id" text,
	"checkout_id" text,
	"product_id" text,
	"original_amount" bigint,
	"original_currency" text,
	CONSTRAINT "analytics_payments_pkey" PRIMARY KEY("site_id","id")
);
--> statement-breakpoint
CREATE TABLE "analytics_pending_payments" (
	"site_id" text,
	"payment_id" text,
	"product_id" text,
	"ts" bigint NOT NULL,
	"payload" text NOT NULL,
	CONSTRAINT "analytics_pending_payments_pkey" PRIMARY KEY("site_id","payment_id")
);
--> statement-breakpoint
CREATE TABLE "analytics_polar_refunds" (
	"site_id" text,
	"order_id" text,
	"amount" bigint,
	"ts" bigint NOT NULL,
	"from_webhook" integer NOT NULL,
	CONSTRAINT "analytics_polar_refunds_pkey" PRIMARY KEY("site_id","order_id","amount")
);
--> statement-breakpoint
CREATE TABLE "analytics_push_keys" (
	"id" integer PRIMARY KEY,
	"public_key" text NOT NULL,
	"private_jwk" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytics_push_outbox" (
	"payment_id" text,
	"site_id" text,
	"created_at" bigint NOT NULL,
	CONSTRAINT "analytics_push_outbox_pkey" PRIMARY KEY("site_id","payment_id")
);
--> statement-breakpoint
CREATE TABLE "analytics_push_subscriptions" (
	"id" text PRIMARY KEY,
	"site_id" text NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"label" text,
	"events" text DEFAULT 'payment,renewal' NOT NULL,
	"muted_sites" text,
	"created_at" bigint NOT NULL,
	"last_ok_at" bigint,
	"failures" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytics_salts" (
	"day" text PRIMARY KEY,
	"salt" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytics_sessions" (
	"site_id" text,
	"id" text,
	"visitor_id" text NOT NULL,
	"started_at" bigint NOT NULL,
	"last_seen_at" bigint NOT NULL,
	"duration" integer DEFAULT 0 NOT NULL,
	"pageviews" integer DEFAULT 0 NOT NULL,
	"goals" integer DEFAULT 0 NOT NULL,
	"hostname" text,
	"entry_page" text,
	"exit_page" text,
	"referrer" text,
	"referrer_domain" text,
	"source" text NOT NULL,
	"channel" text NOT NULL,
	"utm_source" text,
	"utm_medium" text,
	"utm_campaign" text,
	"utm_term" text,
	"utm_content" text,
	"ref" text,
	"country" text,
	"region" text,
	"city" text,
	"browser" text,
	"os" text,
	"device" text,
	"lat" double precision,
	"lon" double precision,
	CONSTRAINT "analytics_sessions_pkey" PRIMARY KEY("site_id","id")
);
--> statement-breakpoint
CREATE TABLE "analytics_sites" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"domain" text NOT NULL,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"api_key" text NOT NULL,
	"dodo_webhook_secret" text,
	"created_at" bigint NOT NULL,
	"owner_id" text,
	"dodo_product_ids" text,
	"stripe_webhook_secret" text,
	"polar_webhook_secret" text,
	"polar_product_ids" text,
	"razorpay_webhook_secret" text,
	"razorpay_filter_ids" text,
	"share_token" text,
	"project_id" uuid NOT NULL,
	"environment" text NOT NULL,
	"key_hash" text NOT NULL,
	"verified" text DEFAULT '{}' NOT NULL,
	"installed_at" bigint
);
--> statement-breakpoint
CREATE TABLE "analytics_visitors" (
	"site_id" text,
	"id" text,
	"first_seen" bigint NOT NULL,
	"user_id" text,
	"name" text,
	"email" text,
	CONSTRAINT "analytics_visitors_pkey" PRIMARY KEY("site_id","id")
);
--> statement-breakpoint
CREATE INDEX "analytics_api_tokens_subject_grantid" ON "analytics_api_tokens" ("subject","grant_id");--> statement-breakpoint
CREATE INDEX "analytics_chart_notes_siteid_ts" ON "analytics_chart_notes" ("site_id","ts");--> statement-breakpoint
CREATE INDEX "analytics_dodo_products_siteid" ON "analytics_dodo_products" ("site_id");--> statement-breakpoint
CREATE INDEX "analytics_events_siteid_ts" ON "analytics_events" ("site_id","ts");--> statement-breakpoint
CREATE INDEX "analytics_events_siteid_sessionid" ON "analytics_events" ("site_id","session_id");--> statement-breakpoint
CREATE INDEX "analytics_events_siteid_visitorid_ts" ON "analytics_events" ("site_id","visitor_id","ts");--> statement-breakpoint
CREATE INDEX "analytics_funnels_siteid" ON "analytics_funnels" ("site_id");--> statement-breakpoint
CREATE INDEX "analytics_oauth_codes_subject" ON "analytics_oauth_codes" ("subject");--> statement-breakpoint
CREATE INDEX "analytics_payments_siteid_ts" ON "analytics_payments" ("site_id","ts");--> statement-breakpoint
CREATE INDEX "analytics_payments_siteid_customerid" ON "analytics_payments" ("site_id","customer_id");--> statement-breakpoint
CREATE INDEX "analytics_payments_siteid_visitorid" ON "analytics_payments" ("site_id","visitor_id");--> statement-breakpoint
CREATE INDEX "analytics_payments_siteid_checkoutid" ON "analytics_payments" ("site_id","checkout_id");--> statement-breakpoint
CREATE INDEX "analytics_pending_payments_siteid" ON "analytics_pending_payments" ("site_id");--> statement-breakpoint
CREATE UNIQUE INDEX "analytics_push_subscriptions_siteid_endpoint" ON "analytics_push_subscriptions" ("site_id","endpoint");--> statement-breakpoint
CREATE INDEX "analytics_sessions_siteid_startedat" ON "analytics_sessions" ("site_id","started_at");--> statement-breakpoint
CREATE INDEX "analytics_sessions_siteid_visitorid_startedat" ON "analytics_sessions" ("site_id","visitor_id","started_at");--> statement-breakpoint
CREATE INDEX "analytics_sessions_siteid_lastseenat" ON "analytics_sessions" ("site_id","last_seen_at");--> statement-breakpoint
CREATE UNIQUE INDEX "analytics_sites_projectid_environment" ON "analytics_sites" ("project_id","environment");--> statement-breakpoint
CREATE UNIQUE INDEX "analytics_sites_sharetoken" ON "analytics_sites" ("share_token");--> statement-breakpoint
CREATE UNIQUE INDEX "analytics_sites_keyhash" ON "analytics_sites" ("key_hash");--> statement-breakpoint
CREATE INDEX "analytics_sites_ownerid" ON "analytics_sites" ("owner_id");--> statement-breakpoint
CREATE INDEX "analytics_visitors_id" ON "analytics_visitors" ("id");--> statement-breakpoint
ALTER TABLE "analytics_api_tokens" ADD CONSTRAINT "analytics_api_tokens_subject_analytics_sites_id_fkey" FOREIGN KEY ("subject") REFERENCES "analytics_sites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_bot_hits" ADD CONSTRAINT "analytics_bot_hits_site_id_analytics_sites_id_fkey" FOREIGN KEY ("site_id") REFERENCES "analytics_sites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_chart_notes" ADD CONSTRAINT "analytics_chart_notes_site_id_analytics_sites_id_fkey" FOREIGN KEY ("site_id") REFERENCES "analytics_sites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_dodo_products" ADD CONSTRAINT "analytics_dodo_products_site_id_analytics_sites_id_fkey" FOREIGN KEY ("site_id") REFERENCES "analytics_sites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_events" ADD CONSTRAINT "analytics_events_site_id_analytics_sites_id_fkey" FOREIGN KEY ("site_id") REFERENCES "analytics_sites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_funnels" ADD CONSTRAINT "analytics_funnels_site_id_analytics_sites_id_fkey" FOREIGN KEY ("site_id") REFERENCES "analytics_sites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_oauth_codes" ADD CONSTRAINT "analytics_oauth_codes_subject_analytics_sites_id_fkey" FOREIGN KEY ("subject") REFERENCES "analytics_sites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_payment_claims" ADD CONSTRAINT "analytics_payment_claims_site_id_analytics_sites_id_fkey" FOREIGN KEY ("site_id") REFERENCES "analytics_sites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_payments" ADD CONSTRAINT "analytics_payments_site_id_analytics_sites_id_fkey" FOREIGN KEY ("site_id") REFERENCES "analytics_sites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_pending_payments" ADD CONSTRAINT "analytics_pending_payments_site_id_analytics_sites_id_fkey" FOREIGN KEY ("site_id") REFERENCES "analytics_sites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_polar_refunds" ADD CONSTRAINT "analytics_polar_refunds_site_id_analytics_sites_id_fkey" FOREIGN KEY ("site_id") REFERENCES "analytics_sites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_push_outbox" ADD CONSTRAINT "analytics_push_outbox_site_id_analytics_sites_id_fkey" FOREIGN KEY ("site_id") REFERENCES "analytics_sites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_push_subscriptions" ADD CONSTRAINT "analytics_push_subscriptions_site_id_analytics_sites_id_fkey" FOREIGN KEY ("site_id") REFERENCES "analytics_sites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_sessions" ADD CONSTRAINT "analytics_sessions_site_id_analytics_sites_id_fkey" FOREIGN KEY ("site_id") REFERENCES "analytics_sites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_sites" ADD CONSTRAINT "analytics_sites_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_visitors" ADD CONSTRAINT "analytics_visitors_site_id_analytics_sites_id_fkey" FOREIGN KEY ("site_id") REFERENCES "analytics_sites"("id") ON DELETE CASCADE;