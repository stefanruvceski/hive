CREATE TABLE `feeder_log` (
	`id` text PRIMARY KEY NOT NULL,
	`at` text NOT NULL,
	`kind` text NOT NULL,
	`result` text NOT NULL,
	`portions` integer,
	`note` text NOT NULL,
	`plan_before` text,
	`plan_after` text,
	`one_day` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE INDEX `feeder_log_at_idx` ON `feeder_log` (`at`);--> statement-breakpoint
CREATE TABLE `feeder_overrides` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`date` text NOT NULL,
	`time` text NOT NULL,
	`original` text,
	`temporary` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `feeder_prefs` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `feeder_presets` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`plan` text NOT NULL,
	`product_id` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `feeder_status` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`product_id` text NOT NULL,
	`online` integer NOT NULL,
	`activity` text,
	`report` integer,
	`last_manual` integer,
	`plan` text,
	`max_portions` integer NOT NULL,
	`read_at` text NOT NULL,
	`sign_in` integer DEFAULT false NOT NULL
);
