CREATE TYPE "catalogue"."career_draft_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "catalogue"."career_draft" (
	"nec_code" text NOT NULL,
	"occupation_code" text NOT NULL,
	"score" real NOT NULL,
	"status" "catalogue"."career_draft_status" DEFAULT 'pending' NOT NULL,
	"prepared_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	CONSTRAINT "career_draft_nec_code_occupation_code_pk" PRIMARY KEY("nec_code","occupation_code")
);
--> statement-breakpoint
ALTER TABLE "catalogue"."career_draft" ADD CONSTRAINT "career_draft_occupation_code_masco_occupation_code_fk" FOREIGN KEY ("occupation_code") REFERENCES "catalogue"."masco_occupation"("code") ON DELETE cascade ON UPDATE no action;