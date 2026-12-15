ALTER TABLE "catalogue"."activity" ADD COLUMN "activity_title_en" text;--> statement-breakpoint
ALTER TABLE "catalogue"."activity" ADD COLUMN "summary" text;--> statement-breakpoint
ALTER TABLE "catalogue"."activity" ADD COLUMN "summary_en" text;--> statement-breakpoint
ALTER TABLE "catalogue"."activity" ADD COLUMN "minutes" integer;--> statement-breakpoint
ALTER TABLE "catalogue"."activity" ADD COLUMN "content" jsonb;