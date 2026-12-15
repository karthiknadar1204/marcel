ALTER TABLE "build_jobs" ADD COLUMN "build_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "build_jobs" ADD COLUMN "task_arn" text;--> statement-breakpoint
ALTER TABLE "build_jobs" ADD COLUMN "artifact" jsonb;--> statement-breakpoint
ALTER TABLE "build_jobs" ADD COLUMN "variables" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
CREATE INDEX "build_jobs_prepared" ON "build_jobs" ("updated_at","deployment_id") WHERE "status" = 'prepared';