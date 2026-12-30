CREATE TABLE "event_guests" (
	"id" serial PRIMARY KEY NOT NULL,
	"event_id" integer NOT NULL,
	"number" integer NOT NULL,
	"name" text NOT NULL,
	"studio" text,
	"note" text,
	"checked_in" boolean DEFAULT false NOT NULL,
	"checked_in_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uniq_guest_event_number" UNIQUE("event_id","number")
);
--> statement-breakpoint
ALTER TABLE "event_registrations" ADD COLUMN "number" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "event_registrations" ADD COLUMN "received_by" text;--> statement-breakpoint
ALTER TABLE "event_guests" ADD CONSTRAINT "event_guests_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- 既有報名依報名時間補編號
UPDATE "event_registrations" r SET "number" = o.n
FROM (
	SELECT "id", row_number() OVER (PARTITION BY "event_id" ORDER BY "created_at", "id") AS n
	FROM "event_registrations"
) o
WHERE o."id" = r."id";--> statement-breakpoint
ALTER TABLE "event_registrations" ADD CONSTRAINT "uniq_reg_event_number" UNIQUE("event_id","number");--> statement-breakpoint
-- 新報名由資料庫編號：同一場活動的 INSERT 排隊，兩個人同時送出也不會拿到同一號
CREATE FUNCTION "set_event_registration_number"() RETURNS trigger AS $$
BEGIN
	PERFORM pg_advisory_xact_lock(hashtext('event_registration_number'), NEW."event_id");
	SELECT coalesce(max("number"), 0) + 1 INTO NEW."number"
	FROM "event_registrations" WHERE "event_id" = NEW."event_id";
	RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER "event_registrations_set_number" BEFORE INSERT ON "event_registrations"
FOR EACH ROW EXECUTE FUNCTION "set_event_registration_number"();
