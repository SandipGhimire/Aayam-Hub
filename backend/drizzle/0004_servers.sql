CREATE TABLE `vps_downtime_events` (
	`id` text PRIMARY KEY NOT NULL,
	`server_id` text NOT NULL,
	`user_id` text NOT NULL,
	`status` text NOT NULL,
	`reason` text NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`acknowledged` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`server_id`) REFERENCES `vps_servers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `vps_downtime_server_idx` ON `vps_downtime_events` (`server_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `vps_downtime_user_ack_idx` ON `vps_downtime_events` (`user_id`,`acknowledged`);--> statement-breakpoint
CREATE TABLE `vps_servers` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`label` text NOT NULL,
	`panel_url` text NOT NULL,
	`server_id` text NOT NULL,
	`token_enc` text NOT NULL,
	`token_hint` text NOT NULL,
	`last_status` text DEFAULT 'unknown' NOT NULL,
	`power_state` text DEFAULT 'unknown' NOT NULL,
	`hostname` text DEFAULT '' NOT NULL,
	`primary_ip` text DEFAULT '' NOT NULL,
	`suspended` integer DEFAULT false NOT NULL,
	`last_error` text DEFAULT '' NOT NULL,
	`last_checked_at` integer,
	`last_down_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `vps_servers_user_idx` ON `vps_servers` (`user_id`);