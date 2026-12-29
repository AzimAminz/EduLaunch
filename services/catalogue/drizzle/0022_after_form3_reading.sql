CREATE TABLE "catalogue"."after_form3_reading" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text NOT NULL,
	"status" text NOT NULL,
	"pages_read" integer DEFAULT 0 NOT NULL,
	"snapshot" jsonb,
	"error" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"loaded_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "after_form3_reading_running" ON "catalogue"."after_form3_reading" USING btree ("source") WHERE "catalogue"."after_form3_reading"."status" = 'running';