CREATE TABLE "post_slots" (
	"id" serial PRIMARY KEY NOT NULL,
	"day" text NOT NULL,
	"idx" integer NOT NULL,
	"role" text NOT NULL,
	"slot_at" timestamp NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"run_id" text,
	"draft_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "trends" ADD COLUMN "importance" real DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "post_slots_day_idx" ON "post_slots" USING btree ("day","idx");--> statement-breakpoint
-- The day plan is built around 3 posts; a value saved from the old settings page would override the new default.
UPDATE "settings" SET "value" = '3'::jsonb WHERE "key" = 'postsPerDay';
