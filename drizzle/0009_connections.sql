CREATE TABLE "buffer_connections" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"secret" text NOT NULL,
	"hint" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "publications" (
	"id" serial PRIMARY KEY NOT NULL,
	"post_id" integer NOT NULL,
	"service" text NOT NULL,
	"channel_id" text,
	"connection" text,
	"external_id" text,
	"status" text DEFAULT 'sending' NOT NULL,
	"link" text,
	"error" text,
	"stats" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "connection" text;--> statement-breakpoint
CREATE UNIQUE INDEX "publications_post_service_idx" ON "publications" USING btree ("post_id","service");