-- DropForeignKey
ALTER TABLE `pin_resets` DROP FOREIGN KEY `password_resets_userId_fkey`;

-- AddForeignKey
ALTER TABLE `pin_resets` ADD CONSTRAINT `pin_resets_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- RedefineIndex
CREATE UNIQUE INDEX `pin_resets_tokenHash_key` ON `pin_resets`(`tokenHash`);
DROP INDEX `password_resets_tokenHash_key` ON `pin_resets`;

