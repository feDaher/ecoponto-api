import { Role } from "../../../../generated/prisma/enums";
import { AppError } from "../../../../shared/errors/AppError";

import type { IMaterialRepository } from "../repositories/IMaterialRepository";

import {
  calculateMaterialStockKg,
  calculateOccupancyPercent,
  calculateOccupancyLevel,
} from "../rules/material-stock.rules";

interface GetCollectionPointMaterialsInput {
  collectionPointId: string;
  userId: string;
  userRole: Role;
}

export class GetCollectionPointMaterialsUseCase {
  constructor(private readonly materialRepository: IMaterialRepository) {}

  async execute(input: GetCollectionPointMaterialsInput) {
    const point = await this.materialRepository.findPointMaterials(input.collectionPointId);

    if (!point) {
      throw new AppError("Collection point not found", 404);
    }

    // Apenas o proprietário do ponto ou ADMIN pode consultar.
    if (input.userRole !== Role.ADMIN && point.collectorId !== input.userId) {
      throw new AppError("You do not have permission to access this collection point", 403);
    }

    const categories = point.categories.map((category) => {
      const stockKg = calculateMaterialStockKg(category.confirmedDisposalsKg, category.withdrawnKg);

      const occupancyPercent = calculateOccupancyPercent(stockKg, category.capacityKg);

      const level = calculateOccupancyLevel(occupancyPercent);

      return {
        code: category.code,
        description: category.description,
        isAccepting: category.isAccepting,
        capacityKg: category.capacityKg,
        stockKg,
        occupancyPercent,
        level,
      };
    });

    const capacityKg =
      Math.round(
        categories.reduce((total, category) => total + (category.capacityKg ?? 0), 0) * 1000,
      ) / 1000;

    const stockKg =
      Math.round(categories.reduce((total, category) => total + category.stockKg, 0) * 1000) / 1000;

    const occupancyPercent =
      capacityKg > 0 ? Number(((stockKg / capacityKg) * 100).toFixed(2)) : null;

    const criticalCount = categories.filter(
      (category) => category.level === "CRITICAL" || category.level === "FULL",
    ).length;

    return {
      categories,
      totals: {
        capacityKg,
        stockKg,
        occupancyPercent,
        criticalCount,
      },
    };
  }
}
