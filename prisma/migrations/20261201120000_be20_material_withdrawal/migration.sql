-- CreateTable
CREATE TABLE `MaterialWithdrawal` (
    `id` VARCHAR(191) NOT NULL,
    `collectionPointId` VARCHAR(191) NOT NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `weightKg` DECIMAL(10, 3) NOT NULL,
    `withdrawnAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `registeredById` VARCHAR(191) NULL,
    `notes` TEXT NULL,

    INDEX `MaterialWithdrawal_collectionPointId_categoryId_idx`(`collectionPointId`, `categoryId`),
    INDEX `MaterialWithdrawal_registeredById_idx`(`registeredById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `MaterialWithdrawal` ADD CONSTRAINT `MaterialWithdrawal_collectionPointId_fkey` FOREIGN KEY (`collectionPointId`) REFERENCES `CollectionPoint`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MaterialWithdrawal` ADD CONSTRAINT `MaterialWithdrawal_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `WasteCategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MaterialWithdrawal` ADD CONSTRAINT `MaterialWithdrawal_registeredById_fkey` FOREIGN KEY (`registeredById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
