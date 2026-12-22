CREATE TABLE `core_error_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` integer NOT NULL,
	`source` text NOT NULL,
	`message` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `core_event_failures` (
	`consumer` text NOT NULL,
	`event_id` integer NOT NULL,
	`attempts` integer NOT NULL,
	`error` text NOT NULL,
	`failed_at` integer NOT NULL,
	PRIMARY KEY(`consumer`, `event_id`)
);
--> statement-breakpoint
CREATE TABLE `money_shop_categories` (
	`tin` text PRIMARY KEY NOT NULL,
	`category_id` text NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `money_categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
DROP INDEX `money_entries_space_date`;--> statement-breakpoint
DROP INDEX `money_entries_recurring_day`;--> statement-breakpoint
ALTER TABLE `money_entries` ADD `occurrence_date` text;--> statement-breakpoint
ALTER TABLE `money_entries` ADD `item_name` text;--> statement-breakpoint
ALTER TABLE `money_entries` ADD `category_manual` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `money_entries_date` ON `money_entries` (`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `money_entries_recurring_occurrence` ON `money_entries` (`recurring_id`,`occurrence_date`);--> statement-breakpoint
ALTER TABLE `habits_completions` ADD `done` integer;--> statement-breakpoint
ALTER TABLE `habits_completions` ADD `skipped` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `habits_habits` ADD `reminder_time` text;--> statement-breakpoint
ALTER TABLE `money_categories` ADD `key` text;--> statement-breakpoint
ALTER TABLE `money_recurring` ADD `generated_through` text;--> statement-breakpoint
ALTER TABLE `split_expenses` ADD `repeat_through` text;--> statement-breakpoint
ALTER TABLE `wallet_receipts` ADD `kind` text DEFAULT 'normal' NOT NULL;--> statement-breakpoint
ALTER TABLE `wallet_receipts` ADD `keep_until` text;--> statement-breakpoint
ALTER TABLE `wallet_receipts` ADD `attempts` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `wallet_receipts` ADD `next_try_at` integer;