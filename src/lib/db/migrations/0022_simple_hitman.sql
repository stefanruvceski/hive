CREATE INDEX `core_events_created_at` ON `core_events` (`created_at`);--> statement-breakpoint
CREATE INDEX `home_app_usage_date` ON `home_app_usage` (`date`);--> statement-breakpoint
CREATE INDEX `habits_completions_date` ON `habits_completions` (`date`);--> statement-breakpoint
CREATE INDEX `habits_todos_done_date` ON `habits_todos` (`done`,`date`);--> statement-breakpoint
CREATE INDEX `money_entries_pair` ON `money_entries` (`pair_id`);--> statement-breakpoint
CREATE INDEX `wallet_receipts_status` ON `wallet_receipts` (`status`);