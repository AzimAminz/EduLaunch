CREATE TABLE "catalogue"."masco_occupation_nec" (
	"occupation_code" text NOT NULL,
	"nec_code" text NOT NULL,
	CONSTRAINT "masco_occupation_nec_occupation_code_nec_code_pk" PRIMARY KEY("occupation_code","nec_code")
);
--> statement-breakpoint
CREATE TABLE "catalogue"."masco_occupation" (
	"code" text PRIMARY KEY NOT NULL,
	"unit_code" text NOT NULL,
	"title" text NOT NULL,
	"title_en" text,
	"tvet" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalogue"."masco_release" (
	"edition" text PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"url" text NOT NULL,
	"retrieved_at" date NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalogue"."masco_unit_group" (
	"code" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"title_en" text,
	"critical" boolean DEFAULT false NOT NULL,
	"salaries" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "catalogue"."masco_occupation_nec" ADD CONSTRAINT "masco_occupation_nec_occupation_code_masco_occupation_code_fk" FOREIGN KEY ("occupation_code") REFERENCES "catalogue"."masco_occupation"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."masco_occupation" ADD CONSTRAINT "masco_occupation_unit_code_masco_unit_group_code_fk" FOREIGN KEY ("unit_code") REFERENCES "catalogue"."masco_unit_group"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "masco_occupation_nec_code_idx" ON "catalogue"."masco_occupation_nec" USING btree ("nec_code");