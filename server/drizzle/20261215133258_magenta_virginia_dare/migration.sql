CREATE TABLE "world_events" (
	"slug" text,
	"kind" text,
	"visitor" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_events_pkey" PRIMARY KEY("slug","kind","visitor")
);
--> statement-breakpoint
CREATE TABLE "world_players" (
	"user_id" text PRIMARY KEY,
	"profile" jsonb,
	"pose" jsonb,
	"saved" text[] DEFAULT '{}'::text[] NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "world_studios" (
	"slug" text PRIMARY KEY,
	"slot" integer NOT NULL UNIQUE,
	"owner_id" text NOT NULL,
	"project_id" uuid UNIQUE,
	"url" text UNIQUE,
	"token" uuid DEFAULT gen_random_uuid() NOT NULL,
	"verified_at" timestamp with time zone,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"category" text NOT NULL,
	"color" text NOT NULL,
	"banner" text,
	"visits" integer DEFAULT 0 NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_studio_source" CHECK (num_nonnulls("project_id", "url") = 1),
	CONSTRAINT "world_studio_slot" CHECK ("slot" >= 0)
);
--> statement-breakpoint
CREATE INDEX "world_reports" ON "world_events" ("created_at") WHERE "kind" = 'report';--> statement-breakpoint
CREATE INDEX "world_studios_owner" ON "world_studios" ("owner_id");--> statement-breakpoint
ALTER TABLE "world_events" ADD CONSTRAINT "world_events_slug_world_studios_slug_fkey" FOREIGN KEY ("slug") REFERENCES "world_studios"("slug") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "world_players" ADD CONSTRAINT "world_players_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "world_studios" ADD CONSTRAINT "world_studios_owner_id_users_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "world_studios" ADD CONSTRAINT "world_studios_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;