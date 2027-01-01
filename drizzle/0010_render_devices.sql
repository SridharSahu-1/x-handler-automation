CREATE TABLE "render_devices" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"credential" text NOT NULL,
	"pair_until" timestamp,
	"enabled" boolean DEFAULT true NOT NULL,
	"seen" timestamp,
	CONSTRAINT "render_devices_credential_unique" UNIQUE("credential")
);
--> statement-breakpoint
CREATE TABLE "render_jobs" (
	"id" serial PRIMARY KEY NOT NULL,
	"request" text NOT NULL,
	"draft_id" integer NOT NULL,
	"fingerprint" text NOT NULL,
	"payload" jsonb,
	"device" integer,
	"lease" text,
	"until" timestamp,
	"deadline" timestamp NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"percent" integer DEFAULT 0 NOT NULL,
	"result" jsonb,
	"finished" timestamp,
	CONSTRAINT "render_jobs_request_unique" UNIQUE("request")
);
--> statement-breakpoint
ALTER TABLE "render_jobs" ADD CONSTRAINT "render_jobs_draft_id_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "public"."drafts"("id") ON DELETE cascade ON UPDATE no action;