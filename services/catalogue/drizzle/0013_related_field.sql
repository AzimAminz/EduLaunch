ALTER TYPE "catalogue"."condition_type" ADD VALUE 'related_field';--> statement-breakpoint
CREATE TABLE "catalogue"."condition_nec" (
	"condition_id" uuid NOT NULL,
	"nec_code" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "condition_nec_condition_id_nec_code_pk" PRIMARY KEY("condition_id","nec_code")
);
--> statement-breakpoint
ALTER TABLE "catalogue"."condition_nec" ADD CONSTRAINT "condition_nec_condition_id_requirement_condition_id_fk" FOREIGN KEY ("condition_id") REFERENCES "catalogue"."requirement_condition"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."condition_nec" ADD CONSTRAINT "condition_nec_nec_code_nec_field_code_fk" FOREIGN KEY ("nec_code") REFERENCES "catalogue"."nec_field"("code") ON DELETE no action ON UPDATE no action;