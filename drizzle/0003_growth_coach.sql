CREATE TABLE "accounts" (
	"handle" text PRIMARY KEY NOT NULL,
	"display_handle" text NOT NULL,
	"followers" integer,
	"bio" text,
	"checked_at" timestamp,
	"regular" boolean DEFAULT false NOT NULL,
	"seen_count" integer DEFAULT 0 NOT NULL,
	"last_seen_at" timestamp DEFAULT now() NOT NULL,
	"suggested_follow_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "api_usage" (
	"api" text NOT NULL,
	"hour" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "api_usage_api_hour_pk" PRIMARY KEY("api","hour")
);
--> statement-breakpoint
CREATE TABLE "growth_snapshots" (
	"day" text PRIMARY KEY NOT NULL,
	"followers" integer NOT NULL,
	"following" integer NOT NULL,
	"posts" integer NOT NULL,
	"taken_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reply_suggestions" ADD COLUMN "mode" text;