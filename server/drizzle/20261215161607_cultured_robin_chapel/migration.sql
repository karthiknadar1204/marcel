CREATE TABLE "world_designs" (
	"slug" text PRIMARY KEY,
	"owner_id" text,
	"guest_key" text,
	"project_id" uuid,
	"design" jsonb NOT NULL,
	"banner" text,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_design_owner" CHECK (num_nonnulls("owner_id", "guest_key") = 1)
);
--> statement-breakpoint
CREATE TABLE "world_votes" (
	"slug" text,
	"voter" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_votes_pkey" PRIMARY KEY("slug","voter")
);
--> statement-breakpoint
CREATE TABLE "world_weeks" (
	"starts_at" timestamp with time zone PRIMARY KEY,
	"standings" jsonb,
	"banner" text
);
--> statement-breakpoint
ALTER TABLE "world_studios" ADD COLUMN "guest_key" text;--> statement-breakpoint
ALTER TABLE "world_studios" ADD COLUMN "votes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "world_studios" ADD COLUMN "last_vote_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "world_studios" ALTER COLUMN "slot" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "world_studios" ALTER COLUMN "owner_id" DROP NOT NULL;--> statement-breakpoint
CREATE INDEX "world_designs_owner" ON "world_designs" ("owner_id");--> statement-breakpoint
CREATE INDEX "world_designs_guest" ON "world_designs" ("guest_key");--> statement-breakpoint
CREATE INDEX "world_designs_project" ON "world_designs" ("project_id");--> statement-breakpoint
CREATE INDEX "world_studios_guest" ON "world_studios" ("guest_key");--> statement-breakpoint
CREATE INDEX "world_studios_queue" ON "world_studios" ("created_at","slug") WHERE "slot" is null;--> statement-breakpoint
ALTER TABLE "world_designs" ADD CONSTRAINT "world_designs_owner_id_users_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "world_designs" ADD CONSTRAINT "world_designs_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "world_votes" ADD CONSTRAINT "world_votes_slug_world_studios_slug_fkey" FOREIGN KEY ("slug") REFERENCES "world_studios"("slug") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "world_studios" ADD CONSTRAINT "world_studio_owner" CHECK (num_nonnulls("owner_id", "guest_key") = 1);