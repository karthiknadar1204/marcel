ALTER TABLE "world_events" DROP CONSTRAINT "world_events_slug_world_studios_slug_fkey";--> statement-breakpoint
ALTER TABLE "world_votes" DROP CONSTRAINT "world_votes_slug_world_studios_slug_fkey";--> statement-breakpoint
DROP TABLE "world_events";--> statement-breakpoint
DROP TABLE "world_players";--> statement-breakpoint
DROP TABLE "world_studios";--> statement-breakpoint
DROP TABLE "world_designs";--> statement-breakpoint
DROP TABLE "world_votes";--> statement-breakpoint
DROP TABLE "world_weeks";