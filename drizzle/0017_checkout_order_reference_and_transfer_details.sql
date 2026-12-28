ALTER TABLE payments ADD COLUMN sender_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN transferred_amount INTEGER;
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN transfer_date TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN order_ref TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE registration_journeys ADD COLUMN order_ref TEXT NOT NULL DEFAULT '';
