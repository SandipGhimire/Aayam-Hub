CREATE TABLE `vps_metric_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`server_id` text NOT NULL,
	`user_id` text NOT NULL,
	`status` text NOT NULL,
	`power_state` text NOT NULL,
	`latency_ms` integer,
	`cpu_pct` real,
	`memory_used_mb` real,
	`disk_used_gb` real,
	`bandwidth_used_gb` real,
	`error` text DEFAULT '' NOT NULL,
	`checked_at` integer NOT NULL,
	FOREIGN KEY (`server_id`) REFERENCES `vps_servers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `vps_metric_logs_server_time_idx` ON `vps_metric_logs` (`server_id`,`checked_at`);--> statement-breakpoint
CREATE INDEX `vps_metric_logs_checked_at_idx` ON `vps_metric_logs` (`checked_at`);--> statement-breakpoint
ALTER TABLE `vps_servers` ADD `details_json` text DEFAULT '{}' NOT NULL;