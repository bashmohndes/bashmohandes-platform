CREATE TABLE `offer_claims` (
  `id` text PRIMARY KEY NOT NULL,
  `user_id` text NOT NULL,
  `email_norm` text DEFAULT '' NOT NULL,
  `phone_norm` text DEFAULT '' NOT NULL,
  `welcome_status` text DEFAULT 'eligible' NOT NULL,
  `welcome_payment_id` text DEFAULT '' NOT NULL,
  `welcome_subscription_id` text DEFAULT '' NOT NULL,
  `welcome_starts_at` integer,
  `welcome_expires_at` integer,
  `post_discount_eligible` integer DEFAULT 0 NOT NULL,
  `reason` text DEFAULT '' NOT NULL,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `offer_claims_user_id_unique` ON `offer_claims` (`user_id`);
--> statement-breakpoint
CREATE INDEX `offer_claims_email_norm_idx` ON `offer_claims` (`email_norm`);
--> statement-breakpoint
CREATE INDEX `offer_claims_phone_norm_idx` ON `offer_claims` (`phone_norm`);
--> statement-breakpoint
ALTER TABLE `payments` ADD `offer_base_level` text DEFAULT '' NOT NULL;
