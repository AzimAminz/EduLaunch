CREATE TYPE "catalogue"."translation_status" AS ENUM('missing', 'pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "catalogue"."translation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"source_text" text NOT NULL,
	"text_en" text,
	"method" text,
	"status" "catalogue"."translation_status" NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "translation_source_text_unique" UNIQUE("source_text")
);
