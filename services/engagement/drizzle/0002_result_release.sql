CREATE TYPE "engagement"."result_exam" AS ENUM('spm', 'stpm', 'matriculation');--> statement-breakpoint
CREATE TABLE "engagement"."result_release" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"exam" "engagement"."result_exam" NOT NULL,
	"exam_year" smallint NOT NULL,
	"release_date" date NOT NULL,
	"source_url" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"recipients" integer
);
--> statement-breakpoint
ALTER TABLE "engagement"."notification" ADD COLUMN "data" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "result_release_exam_year" ON "engagement"."result_release" USING btree ("exam","exam_year");