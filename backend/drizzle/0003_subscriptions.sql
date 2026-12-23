CREATE TABLE `money_subscriptions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`revision` integer NOT NULL,
	`deleted_at` integer,
	`name` text NOT NULL,
	`color` text NOT NULL,
	`currency` text NOT NULL,
	`amount` integer NOT NULL,
	`account_id` text,
	`category_id` text NOT NULL,
	`cycle_count` integer NOT NULL,
	`cycle_unit` text NOT NULL,
	`renew_date` text NOT NULL,
	`remind_days` integer NOT NULL,
	`alert_date` text NOT NULL,
	`note` text NOT NULL,
	`archived` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `money_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `money_categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `money_subscriptions_revision_idx` ON `money_subscriptions` (`user_id`,`revision`);--> statement-breakpoint
CREATE INDEX `money_subscriptions_alert_idx` ON `money_subscriptions` (`alert_date`);--> statement-breakpoint
ALTER TABLE `money_transactions` ADD `subscription_id` text REFERENCES money_subscriptions(id);--> statement-breakpoint
CREATE INDEX `money_transactions_subscription_idx` ON `money_transactions` (`subscription_id`);