ALTER TABLE "build_jobs" ADD COLUMN "build_finished_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deployments" ADD COLUMN "preview_host" text;--> statement-breakpoint
CREATE UNIQUE INDEX "deployments_preview_host" ON "deployments" ("preview_host") WHERE "preview_host" is not null;--> statement-breakpoint
CREATE INDEX "deployments_publishing" ON "deployments" ("created_at","id") WHERE "status" = 'publishing';