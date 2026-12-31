CREATE TABLE `books_catalogs` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`url` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `books_catalogs_url_unique` ON `books_catalogs` (`url`);--> statement-breakpoint
CREATE TABLE `books_countdowns` (
	`id` text PRIMARY KEY NOT NULL,
	`server_id` text,
	`title` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`synced_at` text,
	`deleted` integer DEFAULT false NOT NULL,
	`date` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `books_countdowns_server_id_unique` ON `books_countdowns` (`server_id`);--> statement-breakpoint
CREATE TABLE `books_items` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`author` text DEFAULT '' NOT NULL,
	`format` text NOT NULL,
	`file` text NOT NULL,
	`cover` text,
	`size` integer NOT NULL,
	`digest` text NOT NULL,
	`state` text DEFAULT 'to-read' NOT NULL,
	`finished_at` text,
	`added_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `books_items_digest_unique` ON `books_items` (`digest`);--> statement-breakpoint
CREATE TABLE `books_prefs` (
	`id` integer PRIMARY KEY NOT NULL,
	`opub` integer DEFAULT true NOT NULL,
	`account` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `books_sends` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`way` text NOT NULL,
	`result` text NOT NULL,
	`push_id` text,
	`at` text NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `books_items`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `books_sends_item` ON `books_sends` (`item_id`,`at`);--> statement-breakpoint
CREATE TABLE `books_todos` (
	`id` text PRIMARY KEY NOT NULL,
	`server_id` text,
	`title` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`synced_at` text,
	`deleted` integer DEFAULT false NOT NULL,
	`done` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `books_todos_server_id_unique` ON `books_todos` (`server_id`);