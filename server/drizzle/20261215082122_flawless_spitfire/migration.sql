CREATE TABLE "runtime_requests" (
	"project_id" uuid,
	"deployment_id" uuid NOT NULL,
	"request_id" uuid,
	"started_at" timestamp(3) with time zone NOT NULL,
	"method" text,
	"path" text,
	"host" text,
	"status" integer,
	"duration_ms" double precision,
	"invocation_ms" double precision,
	"init_ms" double precision,
	"memory_mb" integer,
	"capacity_mb" integer,
	"failure" text,
	"trace_id" text,
	"root_span" text,
	"parent_span" text,
	"logs" jsonb DEFAULT '[]' NOT NULL,
	"spans" jsonb DEFAULT '[]' NOT NULL,
	"truncated" boolean DEFAULT false NOT NULL,
	CONSTRAINT "runtime_requests_pkey" PRIMARY KEY("project_id","request_id")
);
--> statement-breakpoint
CREATE INDEX "runtime_recent" ON "runtime_requests" ("project_id","started_at","request_id");--> statement-breakpoint
CREATE INDEX "runtime_deployment" ON "runtime_requests" ("project_id","deployment_id","started_at");--> statement-breakpoint
CREATE INDEX "runtime_trace" ON "runtime_requests" ("project_id","trace_id","started_at");--> statement-breakpoint
CREATE INDEX "runtime_retention" ON "runtime_requests" ("started_at");--> statement-breakpoint
ALTER TABLE "runtime_requests" ADD CONSTRAINT "runtime_requests_EjjIIhvVcVrm_fkey" FOREIGN KEY ("project_id","deployment_id") REFERENCES "deployments"("project_id","id") ON DELETE CASCADE;