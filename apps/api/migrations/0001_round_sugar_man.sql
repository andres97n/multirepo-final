ALTER TABLE "sessions" ADD COLUMN "record_status" text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "record_status" text DEFAULT 'active' NOT NULL;