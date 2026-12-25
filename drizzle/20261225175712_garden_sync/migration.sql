CREATE TABLE `garden_cursor` (
	`user_id` text PRIMARY KEY,
	`seq` integer NOT NULL,
	CONSTRAINT `fk_garden_cursor_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `garden_register` (
	`user_id` text NOT NULL,
	`key` text NOT NULL,
	`field` text NOT NULL,
	`value` text NOT NULL,
	`at` text NOT NULL,
	`op_id` text NOT NULL,
	`seq` integer NOT NULL,
	CONSTRAINT `garden_register_pk` PRIMARY KEY(`user_id`, `key`, `field`),
	CONSTRAINT `fk_garden_register_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `garden_register_seq_idx` ON `garden_register` (`user_id`,`seq`);