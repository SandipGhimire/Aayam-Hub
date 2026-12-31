ALTER TABLE `vps_servers` ADD `group_name` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `vps_servers` ADD `sort_order` integer DEFAULT 0 NOT NULL;