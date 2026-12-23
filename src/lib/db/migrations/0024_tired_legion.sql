CREATE TABLE `health_activities` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`time` text NOT NULL,
	`type` text NOT NULL,
	`name` text NOT NULL,
	`seconds` real NOT NULL,
	`elapsed_seconds` real NOT NULL,
	`meters` real NOT NULL,
	`average_hr` real,
	`max_hr` real,
	`load` real,
	`details` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `health_activities_date` ON `health_activities` (`date`);--> statement-breakpoint
CREATE TABLE `health_coach_notes` (
	`kind` text NOT NULL,
	`date` text NOT NULL,
	`text` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`kind`, `date`)
);
--> statement-breakpoint
CREATE TABLE `health_custom_exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`equipment` text NOT NULL,
	`weights` integer DEFAULT 1 NOT NULL,
	`per_side` integer DEFAULT false NOT NULL,
	`timed` integer DEFAULT false NOT NULL,
	`muscles` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`looks_like` text,
	`archived_at` text
);
--> statement-breakpoint
CREATE TABLE `health_intensity` (
	`date` text PRIMARY KEY NOT NULL,
	`moderate` integer NOT NULL,
	`vigorous` integer NOT NULL,
	`in_workouts` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `health_marks` (
	`kind` text NOT NULL,
	`key` text NOT NULL,
	`date` text NOT NULL,
	PRIMARY KEY(`kind`, `key`)
);
--> statement-breakpoint
CREATE TABLE `health_nights` (
	`date` text PRIMARY KEY NOT NULL,
	`start` integer NOT NULL,
	`end` integer NOT NULL,
	`offset_minutes` integer NOT NULL,
	`source` text NOT NULL,
	`stages` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `health_plan_days` (
	`week` text NOT NULL,
	`weekday` integer NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`time` text NOT NULL,
	`sauna` integer DEFAULT false NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	PRIMARY KEY(`week`, `weekday`)
);
--> statement-breakpoint
CREATE TABLE `health_prefs` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `health_session_exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`position` integer NOT NULL,
	`exercise_id` text,
	`name` text NOT NULL,
	`per_side` integer DEFAULT false NOT NULL,
	`timed` integer DEFAULT false NOT NULL,
	`weights` integer DEFAULT 1 NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`to_failure` integer,
	FOREIGN KEY (`session_id`) REFERENCES `health_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `health_session_exercises_session` ON `health_session_exercises` (`session_id`);--> statement-breakpoint
CREATE TABLE `health_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`started_at` text,
	`finished_at` text,
	`finished` integer DEFAULT false NOT NULL,
	`sauna_minutes` integer DEFAULT 0 NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`watch_synced_at` text,
	`work_seconds` integer,
	`rest_seconds` integer,
	`rests` integer,
	`shared_at` text
);
--> statement-breakpoint
CREATE INDEX `health_sessions_date` ON `health_sessions` (`date`);--> statement-breakpoint
CREATE TABLE `health_sets` (
	`exercise_row_id` text NOT NULL,
	`position` integer NOT NULL,
	`kg` real NOT NULL,
	`reps` integer NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`warmup` integer DEFAULT false NOT NULL,
	PRIMARY KEY(`exercise_row_id`, `position`),
	FOREIGN KEY (`exercise_row_id`) REFERENCES `health_session_exercises`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `health_syncs` (
	`source` text PRIMARY KEY NOT NULL,
	`synced_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `health_weights` (
	`date` text PRIMARY KEY NOT NULL,
	`kg` real NOT NULL,
	`source` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `health_wellness` (
	`date` text PRIMARY KEY NOT NULL,
	`hrv` real,
	`resting_hr` real,
	`sleep_seconds` real,
	`sleep_score` real,
	`sleeping_hr` real,
	`steps` real,
	`respiration` real,
	`oxygen` real,
	`stress` real
);
