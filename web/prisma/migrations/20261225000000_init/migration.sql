-- CreateTable
CREATE TABLE `users` (
    `id` VARCHAR(40) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `email` VARCHAR(190) NOT NULL,
    `passwordHash` VARCHAR(255) NULL,
    `role` ENUM('owner', 'staff') NOT NULL DEFAULT 'owner',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `people` (
    `id` VARCHAR(40) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `role` VARCHAR(30) NOT NULL,
    `phone` VARCHAR(30) NULL,
    `place` VARCHAR(120) NULL,
    `address` VARCHAR(300) NULL,
    `notes` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `createdById` VARCHAR(40) NULL,
    `deletedAt` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `budget_categories` (
    `id` VARCHAR(40) NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `nameMl` VARCHAR(120) NULL,
    `color` VARCHAR(9) NOT NULL,
    `share` DECIMAL(5, 4) NOT NULL DEFAULT 0,
    `custom` BOOLEAN NOT NULL DEFAULT false,
    `position` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `createdById` VARCHAR(40) NULL,
    `deletedAt` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sites` (
    `id` VARCHAR(40) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `location` VARCHAR(160) NOT NULL,
    `areaSqFt` INTEGER NULL,
    `description` TEXT NULL,
    `start` DATE NOT NULL,
    `expectedEnd` DATE NULL,
    `actualEnd` DATE NULL,
    `status` ENUM('active', 'stopped', 'completed') NOT NULL DEFAULT 'active',
    `progress` INTEGER NOT NULL DEFAULT 0,
    `budget` DECIMAL(14, 2) NOT NULL,
    `clientId` VARCHAR(40) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `createdById` VARCHAR(40) NULL,
    `deletedAt` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `site_budgets` (
    `siteId` VARCHAR(40) NOT NULL,
    `categoryId` VARCHAR(40) NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`siteId`, `categoryId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `suppliers` (
    `id` VARCHAR(40) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `contact` VARCHAR(120) NULL,
    `phone` VARCHAR(30) NULL,
    `address` VARCHAR(300) NULL,
    `gstin` VARCHAR(15) NULL,
    `deals` VARCHAR(200) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `createdById` VARCHAR(40) NULL,
    `deletedAt` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `materials` (
    `id` VARCHAR(40) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `shortName` VARCHAR(50) NOT NULL,
    `nameMl` VARCHAR(120) NULL,
    `groupName` VARCHAR(40) NOT NULL,
    `unit` VARCHAR(20) NOT NULL,
    `rate` DECIMAL(12, 2) NULL,
    `supplierId` VARCHAR(40) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `createdById` VARCHAR(40) NULL,
    `deletedAt` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `material_receipts` (
    `id` VARCHAR(40) NOT NULL,
    `siteId` VARCHAR(40) NOT NULL,
    `supplierId` VARCHAR(40) NULL,
    `materialId` VARCHAR(40) NULL,
    `date` DATE NOT NULL,
    `quantity` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `unit` VARCHAR(20) NULL,
    `rate` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `amount` DECIMAL(14, 2) NOT NULL,
    `invoiceNo` VARCHAR(60) NULL,
    `vehicleNo` VARCHAR(30) NULL,
    `note` VARCHAR(500) NULL,
    `billFileId` VARCHAR(40) NULL,
    `opening` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `createdById` VARCHAR(40) NULL,
    `deletedAt` DATETIME(3) NULL,

    INDEX `material_receipts_siteId_date_idx`(`siteId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `workers` (
    `id` VARCHAR(40) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `trade` VARCHAR(60) NOT NULL,
    `dailyWage` DECIMAL(10, 2) NOT NULL,
    `phone` VARCHAR(30) NULL,
    `homeTown` VARCHAR(120) NULL,
    `joined` DATE NULL,
    `photoFileId` VARCHAR(40) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `createdById` VARCHAR(40) NULL,
    `deletedAt` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `site_assignments` (
    `id` VARCHAR(40) NOT NULL,
    `workerId` VARCHAR(40) NOT NULL,
    `siteId` VARCHAR(40) NOT NULL,
    `fromDate` DATE NOT NULL,
    `toDate` DATE NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `createdById` VARCHAR(40) NULL,
    `deletedAt` DATETIME(3) NULL,

    INDEX `site_assignments_siteId_fromDate_idx`(`siteId`, `fromDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `attendance` (
    `id` VARCHAR(40) NOT NULL,
    `siteId` VARCHAR(40) NOT NULL,
    `workerId` VARCHAR(40) NOT NULL,
    `date` DATE NOT NULL,
    `status` ENUM('present', 'half', 'absent') NOT NULL DEFAULT 'present',
    `wage` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `amount` DECIMAL(10, 2) NULL,
    `wagesPaymentId` VARCHAR(40) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `createdById` VARCHAR(40) NULL,
    `deletedAt` DATETIME(3) NULL,

    INDEX `attendance_siteId_date_idx`(`siteId`, `date`),
    INDEX `attendance_workerId_date_idx`(`workerId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fund_receipts` (
    `id` VARCHAR(40) NOT NULL,
    `siteId` VARCHAR(40) NOT NULL,
    `personId` VARCHAR(40) NOT NULL,
    `date` DATE NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `type` ENUM('revenue', 'investment') NOT NULL,
    `mode` VARCHAR(30) NOT NULL,
    `reference` VARCHAR(120) NULL,
    `note` VARCHAR(500) NULL,
    `opening` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `createdById` VARCHAR(40) NULL,
    `deletedAt` DATETIME(3) NULL,

    INDEX `fund_receipts_siteId_date_idx`(`siteId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payments` (
    `id` VARCHAR(40) NOT NULL,
    `siteId` VARCHAR(40) NOT NULL,
    `kind` ENUM('expense', 'supplier', 'wages', 'salary', 'advance') NOT NULL,
    `categoryId` VARCHAR(40) NOT NULL,
    `date` DATE NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `mode` VARCHAR(30) NOT NULL,
    `reference` VARCHAR(120) NULL,
    `description` VARCHAR(300) NULL,
    `notes` TEXT NULL,
    `supplierId` VARCHAR(40) NULL,
    `materialReceiptId` VARCHAR(40) NULL,
    `workerId` VARCHAR(40) NULL,
    `vehicle` VARCHAR(80) NULL,
    `paidTo` VARCHAR(120) NULL,
    `paidToInfo` VARCHAR(300) NULL,
    `paidById` VARCHAR(40) NULL,
    `billFileId` VARCHAR(40) NULL,
    `opening` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `createdById` VARCHAR(40) NULL,
    `deletedAt` DATETIME(3) NULL,

    INDEX `payments_siteId_date_idx`(`siteId`, `date`),
    INDEX `payments_siteId_kind_idx`(`siteId`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_funding` (
    `paymentId` VARCHAR(40) NOT NULL,
    `personId` VARCHAR(40) NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,

    PRIMARY KEY (`paymentId`, `personId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `advance_recoveries` (
    `id` VARCHAR(40) NOT NULL,
    `siteId` VARCHAR(40) NOT NULL,
    `workerId` VARCHAR(40) NOT NULL,
    `date` DATE NOT NULL,
    `amount` DECIMAL(10, 2) NOT NULL,
    `note` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `createdById` VARCHAR(40) NULL,
    `deletedAt` DATETIME(3) NULL,

    INDEX `advance_recoveries_siteId_date_idx`(`siteId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `files` (
    `id` VARCHAR(40) NOT NULL,
    `kind` ENUM('document', 'photo', 'bill', 'portrait') NOT NULL,
    `siteId` VARCHAR(40) NULL,
    `docType` VARCHAR(40) NULL,
    `name` VARCHAR(200) NOT NULL,
    `mime` VARCHAR(80) NOT NULL,
    `size` INTEGER NOT NULL,
    `width` INTEGER NULL,
    `height` INTEGER NULL,
    `pages` INTEGER NULL,
    `storageKey` VARCHAR(300) NULL,
    `thumbKey` VARCHAR(300) NULL,
    `date` DATE NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `createdById` VARCHAR(40) NULL,
    `deletedAt` DATETIME(3) NULL,

    INDEX `files_siteId_kind_idx`(`siteId`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `activity` (
    `id` VARCHAR(40) NOT NULL,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `userId` VARCHAR(40) NULL,
    `action` VARCHAR(20) NOT NULL,
    `record` VARCHAR(40) NOT NULL,
    `recordId` VARCHAR(40) NOT NULL,
    `summary` VARCHAR(300) NOT NULL,
    `before` JSON NULL,
    `after` JSON NULL,

    INDEX `activity_at_idx`(`at`),
    INDEX `activity_record_recordId_idx`(`record`, `recordId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `sites` ADD CONSTRAINT `sites_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `people`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `site_budgets` ADD CONSTRAINT `site_budgets_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `sites`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `site_budgets` ADD CONSTRAINT `site_budgets_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `budget_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `materials` ADD CONSTRAINT `materials_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `suppliers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `material_receipts` ADD CONSTRAINT `material_receipts_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `sites`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `material_receipts` ADD CONSTRAINT `material_receipts_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `suppliers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `material_receipts` ADD CONSTRAINT `material_receipts_materialId_fkey` FOREIGN KEY (`materialId`) REFERENCES `materials`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `material_receipts` ADD CONSTRAINT `material_receipts_billFileId_fkey` FOREIGN KEY (`billFileId`) REFERENCES `files`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `workers` ADD CONSTRAINT `workers_photoFileId_fkey` FOREIGN KEY (`photoFileId`) REFERENCES `files`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `site_assignments` ADD CONSTRAINT `site_assignments_workerId_fkey` FOREIGN KEY (`workerId`) REFERENCES `workers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `site_assignments` ADD CONSTRAINT `site_assignments_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `sites`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attendance` ADD CONSTRAINT `attendance_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `sites`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attendance` ADD CONSTRAINT `attendance_workerId_fkey` FOREIGN KEY (`workerId`) REFERENCES `workers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attendance` ADD CONSTRAINT `attendance_wagesPaymentId_fkey` FOREIGN KEY (`wagesPaymentId`) REFERENCES `payments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fund_receipts` ADD CONSTRAINT `fund_receipts_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `sites`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fund_receipts` ADD CONSTRAINT `fund_receipts_personId_fkey` FOREIGN KEY (`personId`) REFERENCES `people`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `sites`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `budget_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `suppliers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_materialReceiptId_fkey` FOREIGN KEY (`materialReceiptId`) REFERENCES `material_receipts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_workerId_fkey` FOREIGN KEY (`workerId`) REFERENCES `workers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_paidById_fkey` FOREIGN KEY (`paidById`) REFERENCES `people`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_billFileId_fkey` FOREIGN KEY (`billFileId`) REFERENCES `files`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_funding` ADD CONSTRAINT `payment_funding_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_funding` ADD CONSTRAINT `payment_funding_personId_fkey` FOREIGN KEY (`personId`) REFERENCES `people`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `advance_recoveries` ADD CONSTRAINT `advance_recoveries_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `sites`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `advance_recoveries` ADD CONSTRAINT `advance_recoveries_workerId_fkey` FOREIGN KEY (`workerId`) REFERENCES `workers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `files` ADD CONSTRAINT `files_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `sites`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activity` ADD CONSTRAINT `activity_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

