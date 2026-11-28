import { Role } from "../../../../generated/prisma/enums";
import { AppError } from "../../../../shared/errors/AppError";

import type { IMaterialRepository } from "../repositories/IMaterialRepository";
import { calculateMaterialStockKg } from "../rules/material-stock.rules";

interface CreateMaterialWithdrawalInput {
  collectionPointId: string;
  categoryId: string;
  userId: string;
  userRole: Role;
  weightKg: number;
  notes?: string;
}

export class CreateMaterialWithdrawalUseCase {
  constructor(private readonly materialRepository: IMaterialRepository) {}

  async execute(input: CreateMaterialWithdrawalInput) {
    if (
      typeof input.weightKg !== "number" ||
      !Number.isFinite(input.weightKg) ||
      input.weightKg <= 0
    ) {
      throw new AppError("Weight must be greater than zero", 400);
    }

    const roundedWeight = Math.round(input.weightKg * 1000) / 1000;

    if (Math.abs(input.weightKg - roundedWeight) > 0.0000001) {
      throw new AppError("Weight must have at most 3 decimal places", 400);
    }

    if (
      input.notes !== undefined &&
      (typeof input.notes !== "string" || input.notes.length > 10000)
    ) {
      throw new AppError("Invalid withdrawal notes", 400);
    }

    const point = await this.materialRepository.findPointMaterials(input.collectionPointId);

    if (!point) {
      throw new AppError("Collection point not found", 404);
    }

    if (input.userRole !== Role.ADMIN && point.collectorId !== input.userId) {
      throw new AppError("You do not have permission to access this collection point", 403);
    }

    const category = point.categories.find((item) => item.categoryId === input.categoryId);

    if (!category) {
      throw new AppError("Category not found or not accepted by this collection point", 404);
    }

    const stockKg = calculateMaterialStockKg(category.confirmedDisposalsKg, category.withdrawnKg);

    const stockInGrams = Math.round(stockKg * 1000);
    const withdrawalInGrams = Math.round(roundedWeight * 1000);

    if (withdrawalInGrams > stockInGrams) {
      throw new AppError("Withdrawal weight exceeds available stock", 422);
    }

    // A validação definitiva também será feita dentro do repositório,
    // usando transação para proteger contra retiradas simultâneas.
    const withdrawal = await this.materialRepository.createWithdrawal({
      collectionPointId: input.collectionPointId,
      categoryId: input.categoryId,
      registeredById: input.userId,
      weightKg: roundedWeight,
      notes: input.notes?.trim() || undefined,
    });

    if (!withdrawal) {
      throw new AppError("Withdrawal weight exceeds available stock", 422);
    }

    return withdrawal;
  }
}
