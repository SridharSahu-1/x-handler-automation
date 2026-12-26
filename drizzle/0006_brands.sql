DROP INDEX "post_slots_day_idx";--> statement-breakpoint
ALTER TABLE "drafts" ADD COLUMN "brand" text DEFAULT 'tech' NOT NULL;--> statement-breakpoint
ALTER TABLE "post_slots" ADD COLUMN "brand" text DEFAULT 'tech' NOT NULL;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "brand" text DEFAULT 'tech' NOT NULL;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "link" text;--> statement-breakpoint
CREATE UNIQUE INDEX "post_slots_brand_day_idx" ON "post_slots" USING btree ("brand","day","idx");