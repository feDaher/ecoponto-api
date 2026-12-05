-- CreateTable
CREATE TABLE `CollectionPointSuggestion` (
    `id` VARCHAR(191) NOT NULL,
    `collectionPointId` VARCHAR(191) NOT NULL,
    `submittedById` VARCHAR(191) NULL,
    `topic` ENUM('ADDRESS', 'HOURS', 'MATERIALS', 'CONTACT', 'OTHER') NOT NULL,
    `message` VARCHAR(1000) NOT NULL,
    `status` ENUM('OPEN', 'RESOLVED') NOT NULL DEFAULT 'OPEN',
    `resolvedById` VARCHAR(191) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `CollectionPointSuggestion_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `CollectionPointSuggestion_collectionPointId_createdAt_idx`(`collectionPointId`, `createdAt`),
    INDEX `CollectionPointSuggestion_submittedById_idx`(`submittedById`),
    INDEX `CollectionPointSuggestion_resolvedById_idx`(`resolvedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `CollectionPointSuggestion` ADD CONSTRAINT `CollectionPointSuggestion_collectionPointId_fkey` FOREIGN KEY (`collectionPointId`) REFERENCES `CollectionPoint`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CollectionPointSuggestion` ADD CONSTRAINT `CollectionPointSuggestion_submittedById_fkey` FOREIGN KEY (`submittedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CollectionPointSuggestion` ADD CONSTRAINT `CollectionPointSuggestion_resolvedById_fkey` FOREIGN KEY (`resolvedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
