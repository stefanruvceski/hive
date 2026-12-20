CREATE TABLE `split_expenses` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`title` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`currency` text NOT NULL,
	`rate` real DEFAULT 1 NOT NULL,
	`date` text NOT NULL,
	`category` text NOT NULL,
	`method` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`repeat` text,
	`repeat_of` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `split_groups`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `split_expenses_group_date` ON `split_expenses` (`group_id`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `split_expenses_repeat_day` ON `split_expenses` (`repeat_of`,`date`);--> statement-breakpoint
CREATE TABLE `split_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`currency` text NOT NULL,
	`simplify` integer DEFAULT true NOT NULL,
	`default_method` text,
	`default_values` text,
	`archived_at` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `split_item_people` (
	`item_id` text NOT NULL,
	`person_id` text NOT NULL,
	PRIMARY KEY(`item_id`, `person_id`),
	FOREIGN KEY (`item_id`) REFERENCES `split_items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`person_id`) REFERENCES `split_people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `split_items` (
	`id` text PRIMARY KEY NOT NULL,
	`expense_id` text NOT NULL,
	`name` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`position` integer NOT NULL,
	FOREIGN KEY (`expense_id`) REFERENCES `split_expenses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `split_items_expense` ON `split_items` (`expense_id`);--> statement-breakpoint
CREATE TABLE `split_members` (
	`group_id` text NOT NULL,
	`person_id` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`group_id`, `person_id`),
	FOREIGN KEY (`group_id`) REFERENCES `split_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`person_id`) REFERENCES `split_people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `split_payers` (
	`expense_id` text NOT NULL,
	`person_id` text NOT NULL,
	`amount_minor` integer NOT NULL,
	PRIMARY KEY(`expense_id`, `person_id`),
	FOREIGN KEY (`expense_id`) REFERENCES `split_expenses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`person_id`) REFERENCES `split_people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `split_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`from_id` text NOT NULL,
	`to_id` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`date` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `split_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`from_id`) REFERENCES `split_people`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`to_id`) REFERENCES `split_people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `split_payments_group_date` ON `split_payments` (`group_id`,`date`);--> statement-breakpoint
CREATE TABLE `split_people` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`is_me` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `split_shares` (
	`expense_id` text NOT NULL,
	`person_id` text NOT NULL,
	`value` real NOT NULL,
	PRIMARY KEY(`expense_id`, `person_id`),
	FOREIGN KEY (`expense_id`) REFERENCES `split_expenses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`person_id`) REFERENCES `split_people`(`id`) ON UPDATE no action ON DELETE no action
);
