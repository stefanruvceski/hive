CREATE TABLE `prints_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`printer_id` text,
	`printer_job_id` integer,
	`paper` text DEFAULT 'postcard' NOT NULL,
	`copies` integer NOT NULL,
	`finish` text NOT NULL,
	`status` text NOT NULL,
	`problem` text,
	`created_at` text NOT NULL,
	`finished_at` text,
	FOREIGN KEY (`printer_id`) REFERENCES `prints_printers`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `prints_jobs_created_at` ON `prints_jobs` (`created_at`);--> statement-breakpoint
CREATE TABLE `prints_printers` (
	`id` text PRIMARY KEY NOT NULL,
	`uuid` text,
	`name` text NOT NULL,
	`host` text NOT NULL,
	`port` integer NOT NULL,
	`created_at` text NOT NULL,
	`last_used_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `prints_printers_uuid_unique` ON `prints_printers` (`uuid`);