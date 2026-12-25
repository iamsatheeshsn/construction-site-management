-- AlterTable
ALTER TABLE `activity` ADD COLUMN `changeId` VARCHAR(40) NULL,
    ADD COLUMN `rev` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `advance_recoveries` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `editedOn` VARCHAR(40) NULL,
    ADD COLUMN `paymentId` VARCHAR(40) NULL,
    ADD COLUMN `rev` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `attendance` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `editedOn` VARCHAR(40) NULL,
    ADD COLUMN `rev` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `budget_categories` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `editedOn` VARCHAR(40) NULL,
    ADD COLUMN `rev` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `fund_receipts` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `editedOn` VARCHAR(40) NULL,
    ADD COLUMN `paymentId` VARCHAR(40) NULL,
    ADD COLUMN `rev` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `material_receipts` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `editedOn` VARCHAR(40) NULL,
    ADD COLUMN `rev` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `materials` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `editedOn` VARCHAR(40) NULL,
    ADD COLUMN `rev` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `payments` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `editedOn` VARCHAR(40) NULL,
    ADD COLUMN `rev` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `people` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `editedOn` VARCHAR(40) NULL,
    ADD COLUMN `rev` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `site_assignments` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `editedOn` VARCHAR(40) NULL,
    ADD COLUMN `rev` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `sites` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `editedOn` VARCHAR(40) NULL,
    ADD COLUMN `rev` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `suppliers` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `editedOn` VARCHAR(40) NULL,
    ADD COLUMN `rev` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `workers` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `editedOn` VARCHAR(40) NULL,
    ADD COLUMN `rev` INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE `sync_state` (
    `id` INTEGER NOT NULL,
    `rev` INTEGER NOT NULL,
    `book` VARCHAR(40) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sync_changes` (
    `id` VARCHAR(40) NOT NULL,
    `userId` VARCHAR(40) NOT NULL,
    `device` VARCHAR(40) NOT NULL,
    `label` VARCHAR(300) NOT NULL,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `unused` BOOLEAN NOT NULL DEFAULT false,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `activity_rev_idx` ON `activity`(`rev`);

-- CreateIndex
CREATE INDEX `activity_changeId_idx` ON `activity`(`changeId`);

-- CreateIndex
CREATE INDEX `advance_recoveries_rev_idx` ON `advance_recoveries`(`rev`);

-- CreateIndex
CREATE INDEX `attendance_rev_idx` ON `attendance`(`rev`);

-- CreateIndex
CREATE INDEX `budget_categories_rev_idx` ON `budget_categories`(`rev`);

-- CreateIndex
CREATE INDEX `fund_receipts_rev_idx` ON `fund_receipts`(`rev`);

-- CreateIndex
CREATE INDEX `material_receipts_rev_idx` ON `material_receipts`(`rev`);

-- CreateIndex
CREATE INDEX `materials_rev_idx` ON `materials`(`rev`);

-- CreateIndex
CREATE INDEX `payments_rev_idx` ON `payments`(`rev`);

-- CreateIndex
CREATE INDEX `people_rev_idx` ON `people`(`rev`);

-- CreateIndex
CREATE INDEX `site_assignments_rev_idx` ON `site_assignments`(`rev`);

-- CreateIndex
CREATE INDEX `sites_rev_idx` ON `sites`(`rev`);

-- CreateIndex
CREATE INDEX `suppliers_rev_idx` ON `suppliers`(`rev`);

-- CreateIndex
CREATE INDEX `workers_rev_idx` ON `workers`(`rev`);

-- AddForeignKey
ALTER TABLE `fund_receipts` ADD CONSTRAINT `fund_receipts_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `advance_recoveries` ADD CONSTRAINT `advance_recoveries_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

