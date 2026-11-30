-- INT-10: recibo registrado pelo coletor no balcão. O doador pode ser um cidadão cadastrado
-- (citizenId) ou anônimo (citizenId nulo, donorName opcional). A FK continua RESTRICT.
ALTER TABLE `DisposalRecord`
  MODIFY COLUMN `citizenId` VARCHAR(191) NULL,
  ADD COLUMN `donorName` VARCHAR(191) NULL,
  ADD COLUMN `destination` ENUM('RECYCLING', 'REUSE', 'COMPOSTING', 'ENERGY_RECOVERY', 'OTHER') NULL;
