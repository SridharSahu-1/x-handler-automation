CREATE TABLE "worker_packages" (
	"sha256" text PRIMARY KEY NOT NULL,
	"archive" "bytea" NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
