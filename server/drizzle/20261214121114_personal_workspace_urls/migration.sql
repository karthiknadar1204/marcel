CREATE SEQUENCE "public"."workspace_suffix" START WITH 1000;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "workspace_slug" text;
--> statement-breakpoint
CREATE FUNCTION public.assign_workspace_slug() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  handle text := lower(split_part(NEW.email, '@', 1) COLLATE "C");
BEGIN
  handle := trim(both '-' from left(regexp_replace(handle, '[^a-z0-9]+', '-', 'g'), 48));
  NEW.workspace_slug := coalesce(nullif(handle, ''), 'workspace') || '-' || nextval('public.workspace_suffix');
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER assign_workspace_slug
BEFORE INSERT OR UPDATE OF workspace_slug ON "users"
FOR EACH ROW WHEN (NEW.workspace_slug IS NULL)
EXECUTE FUNCTION public.assign_workspace_slug();
--> statement-breakpoint
UPDATE "users" SET "workspace_slug" = DEFAULT WHERE "workspace_slug" IS NULL;
--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "workspace_slug" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_workspace_slug_key" UNIQUE ("workspace_slug");
