-- The owner logs in with a phone number and a PIN instead of an email and a password.
ALTER TABLE `users` ADD COLUMN `phone` VARCHAR(15) NOT NULL,
    MODIFY `email` VARCHAR(190) NULL,
    CHANGE `passwordHash` `pinHash` VARCHAR(255) NULL;
CREATE UNIQUE INDEX `users_phone_key` ON `users`(`phone`);
RENAME TABLE `password_resets` TO `pin_resets`;
