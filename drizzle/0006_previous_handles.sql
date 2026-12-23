CREATE TABLE `previous_handles` (
	`handle` text PRIMARY KEY NOT NULL,
	`ownerId` text,
	FOREIGN KEY (`ownerId`) REFERENCES `payment_profiles`(`ownerId`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `previous_handles_by_owner` ON `previous_handles` (`ownerId`);