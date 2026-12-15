CREATE TYPE "build_job_status" AS ENUM('queued', 'running', 'succeeded', 'failed', 'canceled');--> statement-breakpoint
CREATE TYPE "deployment_environment" AS ENUM('preview', 'production');--> statement-breakpoint
CREATE TYPE "deployment_status" AS ENUM('queued', 'preparing', 'building', 'publishing', 'ready', 'failed', 'canceled');--> statement-breakpoint
CREATE TYPE "deployment_trigger" AS ENUM('manual', 'redeploy', 'push', 'pull_request');--> statement-breakpoint
CREATE TABLE "build_jobs" (
	"deployment_id" uuid PRIMARY KEY,
	"status" "build_job_status" DEFAULT 'queued'::"build_job_status" NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lease_token" uuid,
	"lease_expires_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "build_jobs_attempts" CHECK ("attempts" >= 0),
	CONSTRAINT "build_jobs_lease" CHECK (
    ("status" = 'running') = ("lease_token" is not null)
    and ("status" = 'running') = ("lease_expires_at" is not null)
  )
);
--> statement-breakpoint
CREATE TABLE "deployment_events" (
	"deployment_id" uuid,
	"sequence" bigint GENERATED ALWAYS AS IDENTITY (sequence name "deployment_events_sequence_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"status" "deployment_status" NOT NULL,
	"message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deployment_events_pkey" PRIMARY KEY("deployment_id","sequence")
);
--> statement-breakpoint
CREATE TABLE "deployments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"project_id" uuid NOT NULL,
	"request_id" uuid,
	"environment" "deployment_environment" NOT NULL,
	"trigger" "deployment_trigger" NOT NULL,
	"status" "deployment_status" DEFAULT 'queued'::"deployment_status" NOT NULL,
	"repository_id" bigint NOT NULL,
	"repository" text NOT NULL,
	"github_installation_id" bigint,
	"branch" text NOT NULL,
	"commit_sha" text NOT NULL,
	"commit_message" text NOT NULL,
	"commit_author" text,
	"commit_date" timestamp with time zone,
	"root" text NOT NULL,
	"framework" text NOT NULL,
	"package_manager" text,
	"install_command" text,
	"build_command" text,
	"output_directory" text,
	"failure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	CONSTRAINT "deployments_commit_sha" CHECK ("commit_sha" ~ '^[0-9a-f]{40}$'),
	CONSTRAINT "deployments_time_order" CHECK (
    "started_at" >= "created_at" and "finished_at" >= coalesce("started_at", "created_at")
  ),
	CONSTRAINT "deployments_finished" CHECK (
    ("status" in ('ready', 'failed', 'canceled')) = ("finished_at" is not null)
  ),
	CONSTRAINT "deployments_started" CHECK (
    "status" in ('failed', 'canceled') or ("status" = 'queued') = ("started_at" is null)
  )
);
--> statement-breakpoint
CREATE INDEX "build_jobs_pending" ON "build_jobs" ("available_at","deployment_id") WHERE "status" = 'queued';--> statement-breakpoint
CREATE INDEX "build_jobs_expiring" ON "build_jobs" ("lease_expires_at","deployment_id") WHERE "status" = 'running';--> statement-breakpoint
CREATE UNIQUE INDEX "deployments_project_request" ON "deployments" ("project_id","request_id") WHERE "request_id" is not null;--> statement-breakpoint
CREATE INDEX "deployments_project_history" ON "deployments" ("project_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "deployments_project_environment_history" ON "deployments" ("project_id","environment","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "deployments_project_commit" ON "deployments" ("project_id","commit_sha");--> statement-breakpoint
ALTER TABLE "build_jobs" ADD CONSTRAINT "build_jobs_deployment_id_deployments_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "deployments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "deployment_events" ADD CONSTRAINT "deployment_events_deployment_id_deployments_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "deployments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;