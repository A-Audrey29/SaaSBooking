CREATE TABLE "directory_booking" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" uuid NOT NULL,
	"centre_id" uuid NOT NULL,
	"requested_by" uuid,
	"besoin" text NOT NULL,
	"lieu" text,
	"preferred_date" date NOT NULL,
	"start_at" timestamp with time zone,
	"end_at" timestamp with time zone,
	"statut" text DEFAULT 'pending' NOT NULL,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "directory_booking_statut_check" CHECK ("directory_booking"."statut" IN ('pending', 'confirmed', 'refused', 'cancelled')),
	CONSTRAINT "directory_booking_times_check" CHECK ("directory_booking"."statut" <> 'confirmed' OR ("directory_booking"."start_at" IS NOT NULL AND "directory_booking"."end_at" IS NOT NULL AND "directory_booking"."end_at" > "directory_booking"."start_at"))
);
--> statement-breakpoint
ALTER TABLE "directory_booking" ADD CONSTRAINT "directory_booking_provider_id_provider_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."provider"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "directory_booking" ADD CONSTRAINT "directory_booking_centre_id_centre_id_fk" FOREIGN KEY ("centre_id") REFERENCES "public"."centre"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "directory_booking" ADD CONSTRAINT "directory_booking_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "directory_booking_provider_idx" ON "directory_booking" USING btree ("provider_id");--> statement-breakpoint
CREATE INDEX "directory_booking_centre_idx" ON "directory_booking" USING btree ("centre_id");--> statement-breakpoint
CREATE INDEX "directory_booking_statut_idx" ON "directory_booking" USING btree ("statut");
-- rollback: DROP TABLE "directory_booking";
