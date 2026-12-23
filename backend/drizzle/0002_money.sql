CREATE TABLE `money_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`revision` integer NOT NULL,
	`deleted_at` integer,
	`name` text NOT NULL,
	`color` text NOT NULL,
	`type` text NOT NULL,
	`currency` text NOT NULL,
	`opening_balance` integer NOT NULL,
	`opening_date` text NOT NULL,
	`opening_price` integer,
	`archived` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `money_accounts_revision_idx` ON `money_accounts` (`user_id`,`revision`);--> statement-breakpoint
CREATE TABLE `money_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`revision` integer NOT NULL,
	`deleted_at` integer,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`icon` text NOT NULL,
	`color` text NOT NULL,
	`archived` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `money_categories_revision_idx` ON `money_categories` (`user_id`,`revision`);--> statement-breakpoint
CREATE TABLE `money_people` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`revision` integer NOT NULL,
	`deleted_at` integer,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`note` text NOT NULL,
	`opening_balance` integer NOT NULL,
	`opening_date` text NOT NULL,
	`due_date` text,
	`archived` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `money_people_revision_idx` ON `money_people` (`user_id`,`revision`);--> statement-breakpoint
CREATE TABLE `money_transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`revision` integer NOT NULL,
	`deleted_at` integer,
	`type` text NOT NULL,
	`date` text NOT NULL,
	`account_id` text,
	`amount` integer NOT NULL,
	`to_account_id` text,
	`to_amount` integer,
	`charge` integer NOT NULL,
	`charge_from` text,
	`price` integer,
	`person_id` text,
	`category_id` text,
	`note` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `money_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`to_account_id`) REFERENCES `money_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`person_id`) REFERENCES `money_people`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `money_categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `money_transactions_revision_idx` ON `money_transactions` (`user_id`,`revision`);--> statement-breakpoint
CREATE INDEX `money_transactions_account_idx` ON `money_transactions` (`account_id`);--> statement-breakpoint
CREATE INDEX `money_transactions_to_account_idx` ON `money_transactions` (`to_account_id`);--> statement-breakpoint
CREATE INDEX `money_transactions_person_idx` ON `money_transactions` (`person_id`);--> statement-breakpoint
CREATE INDEX `money_transactions_category_idx` ON `money_transactions` (`category_id`);--> statement-breakpoint
ALTER TABLE `users` ADD `money_revision` integer DEFAULT 0 NOT NULL;