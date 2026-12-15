CREATE TYPE "release_action" AS ENUM('deploy', 'promote', 'rollback', 'resume');--> statement-breakpoint
CREATE TABLE "production_releases" (
	"project_id" uuid,
	"revision" integer,
	"action" "release_action" NOT NULL,
	"actor_id" text NOT NULL,
	"previous_id" uuid,
	"deployment_id" uuid NOT NULL,
	"auto_assign" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "production_releases_pkey" PRIMARY KEY("project_id","revision")
);
--> statement-breakpoint
CREATE TABLE "production_routes" (
	"project_id" uuid PRIMARY KEY,
	"host" text NOT NULL UNIQUE,
	"current_id" uuid,
	"pending_id" uuid,
	"auto_assign" boolean DEFAULT true NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "deployments" ADD COLUMN "promoted_from_id" uuid;--> statement-breakpoint
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_project_identity" UNIQUE("project_id","id");--> statement-breakpoint
CREATE INDEX "production_releases_deployment" ON "production_releases" ("deployment_id");--> statement-breakpoint
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_OSW0vPPTpVE5_fkey" FOREIGN KEY ("project_id","promoted_from_id") REFERENCES "deployments"("project_id","id");--> statement-breakpoint
ALTER TABLE "production_releases" ADD CONSTRAINT "production_releases_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "production_releases" ADD CONSTRAINT "production_releases_actor_id_users_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "production_releases" ADD CONSTRAINT "production_releases_IxgOMgkFybvh_fkey" FOREIGN KEY ("project_id","deployment_id") REFERENCES "deployments"("project_id","id");--> statement-breakpoint
ALTER TABLE "production_releases" ADD CONSTRAINT "production_releases_oDiwxXTEuGkD_fkey" FOREIGN KEY ("project_id","previous_id") REFERENCES "deployments"("project_id","id");--> statement-breakpoint
ALTER TABLE "production_routes" ADD CONSTRAINT "production_routes_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "production_routes" ADD CONSTRAINT "production_routes_7Ycc8nNfFgen_fkey" FOREIGN KEY ("project_id","current_id") REFERENCES "deployments"("project_id","id");--> statement-breakpoint
ALTER TABLE "production_routes" ADD CONSTRAINT "production_routes_uOPsvrwtl5Q9_fkey" FOREIGN KEY ("project_id","pending_id") REFERENCES "deployments"("project_id","id");