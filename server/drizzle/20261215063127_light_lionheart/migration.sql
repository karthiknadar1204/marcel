CREATE TABLE "branch_routes" (
	"project_id" uuid,
	"branch" text,
	"pull_request" integer,
	"deployment_id" uuid NOT NULL,
	"host" text,
	CONSTRAINT "branch_routes_pkey" PRIMARY KEY("project_id","branch")
);
--> statement-breakpoint
ALTER TABLE "deployments" ADD COLUMN "runtime_version" text;--> statement-breakpoint
ALTER TABLE "deployments" ADD COLUMN "reported_status" "deployment_status";--> statement-breakpoint
CREATE INDEX "projects_github_source" ON "projects" ("github_installation_id","repository_id");--> statement-breakpoint
CREATE INDEX "deployments_pending_report" ON "deployments" ("created_at") WHERE "trigger" in ('push','pull_request') and "reported_status" is distinct from "status";--> statement-breakpoint
ALTER TABLE "branch_routes" ADD CONSTRAINT "branch_routes_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "branch_routes" ADD CONSTRAINT "branch_routes_Ugw966CTUr9W_fkey" FOREIGN KEY ("project_id","deployment_id") REFERENCES "deployments"("project_id","id");