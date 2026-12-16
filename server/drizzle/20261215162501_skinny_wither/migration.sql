ALTER TABLE "world_studios" ADD COLUMN "submitted_url" text;--> statement-breakpoint
ALTER TABLE "world_studios" ADD CONSTRAINT "world_studio_weekly_limit" CHECK ("slot" < 100);