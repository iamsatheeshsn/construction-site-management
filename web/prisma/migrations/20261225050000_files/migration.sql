-- AlterTable
ALTER TABLE `files` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `editedOn` VARCHAR(40) NULL,
    ADD COLUMN `rev` INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX `files_rev_idx` ON `files`(`rev`);
