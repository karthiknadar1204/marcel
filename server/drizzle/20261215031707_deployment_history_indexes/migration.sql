DROP INDEX "deployments_project_history";--> statement-breakpoint
DROP INDEX "deployments_project_environment_history";--> statement-breakpoint
CREATE INDEX "deployments_project_created_at" ON "deployments" ("project_id","created_at","id");--> statement-breakpoint
CREATE INDEX "deployments_project_environment_created_at" ON "deployments" ("project_id","environment","created_at","id");