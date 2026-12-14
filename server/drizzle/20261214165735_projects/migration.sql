CREATE TYPE "variable_target" AS ENUM('both', 'production', 'preview');--> statement-breakpoint
CREATE TABLE "project_variables" (
	"project_id" uuid,
	"key" text,
	"target" "variable_target",
	"encrypted_value" text NOT NULL,
	CONSTRAINT "project_variables_pkey" PRIMARY KEY("project_id","key","target")
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"github_account_id" text NOT NULL,
	"github_installation_id" bigint,
	"repository_id" bigint NOT NULL,
	"repository" text NOT NULL,
	"private" boolean NOT NULL,
	"branch" text NOT NULL,
	"root" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "projects_owner_name" ON "projects" ("user_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "projects_owner_source" ON "projects" ("user_id","repository_id","root");--> statement-breakpoint
ALTER TABLE "project_variables" ADD CONSTRAINT "project_variables_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;