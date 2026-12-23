DROP TABLE "engagement"."contact_message" CASCADE;--> statement-breakpoint
DROP TABLE "engagement"."support_ticket" CASCADE;--> statement-breakpoint
DROP TYPE "engagement"."contact_category";--> statement-breakpoint
DROP TYPE "engagement"."ticket_category";--> statement-breakpoint
DROP TYPE "engagement"."ticket_status";--> statement-breakpoint
DELETE FROM "engagement"."notification" WHERE "notification_type" = 'ticket_replied';
