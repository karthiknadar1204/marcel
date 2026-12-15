CREATE TABLE "project_domains" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"project_id" uuid NOT NULL,
	"hostname" text NOT NULL,
	"token" uuid DEFAULT gen_random_uuid() NOT NULL,
	"verified_at" timestamp with time zone,
	"target" text,
	"tenant_id" text,
	"validation_url" text,
	"validation_redirect" text,
	"mode" text NOT NULL,
	"tls" text DEFAULT 'pending' NOT NULL,
	"routing" boolean DEFAULT false NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"redirect" boolean DEFAULT false NOT NULL,
	"removing" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "build_settings" jsonb;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "cache_id" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "deployments" ADD COLUMN "rebuilt_from_id" uuid;--> statement-breakpoint
ALTER TABLE "deployments" ADD COLUMN "build_settings" jsonb;--> statement-breakpoint
ALTER TABLE "production_releases" ADD COLUMN "reason" text;--> statement-breakpoint
CREATE UNIQUE INDEX "project_domain_name" ON "project_domains" ("project_id","hostname");--> statement-breakpoint
CREATE UNIQUE INDEX "verified_domain" ON "project_domains" ("hostname") WHERE "verified_at" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "primary_domain" ON "project_domains" ("project_id") WHERE "is_primary";--> statement-breakpoint
CREATE INDEX "domain_checks" ON "project_domains" ("project_id","created_at");--> statement-breakpoint
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_qkw3u35KmNnU_fkey" FOREIGN KEY ("project_id","rebuilt_from_id") REFERENCES "deployments"("project_id","id");--> statement-breakpoint
ALTER TABLE "project_domains" ADD CONSTRAINT "project_domains_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;