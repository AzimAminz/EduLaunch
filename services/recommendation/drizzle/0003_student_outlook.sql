CREATE TABLE "recommendation"."student_outlook" (
	"student_id" uuid PRIMARY KEY NOT NULL,
	"outlook" jsonb NOT NULL,
	"first_generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scoring_version" integer NOT NULL
);
