CREATE TABLE `health_workout_exercises` (
	`starts_on` text NOT NULL,
	`kind` text NOT NULL,
	`position` integer NOT NULL,
	`exercise_id` text NOT NULL,
	`sets` integer NOT NULL,
	`reps` integer NOT NULL,
	`kg` real,
	`saved_at` text NOT NULL,
	PRIMARY KEY(`starts_on`, `kind`, `position`)
);
