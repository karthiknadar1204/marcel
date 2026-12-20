ALTER TABLE "projects" ADD COLUMN "deletion_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "deletion_error" text;--> statement-breakpoint
CREATE INDEX "pending_project_deletions" ON "projects" ("deletion_requested_at") WHERE "deletion_requested_at" is not null;