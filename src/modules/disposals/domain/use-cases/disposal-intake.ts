import { CollectionPointStatus } from "../../../../generated/prisma/enums";
import { AppError } from "../../../../shared/errors/AppError";
import type { IWasteCategoryRepository } from "../../../waste-categories/domain/repositories/IWasteCategoryRepository";
import type { DisposalPoint } from "../entities/Disposal";
import type { IDisposalRepository } from "../repositories/IDisposalRepository";
import { roundWeight } from "../rules/points-rules";

const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;
// A disposal is logged around the time of the delivery; older dates would let points be farmed
// for deliveries nobody can check anymore.
export const MAX_BACKDATE_DAYS = 30;
const MAX_BACKDATE_MS = MAX_BACKDATE_DAYS * 24 * 60 * 60 * 1000;

export interface DisposalIntakeInput {
  collectionPointId: string;
  categoryId: string;
  weightKg: number;
  disposedAt?: Date;
}

export interface DisposalIntake {
  collectionPointId: string;
  categoryId: string;
  weightKg: number;
  disposedAt: Date;
}

/**
 * Rules shared by every way of logging a disposal (citizen in the app, collector at the counter):
 * date window, weight, approved point, active category accepted by the point. `checkPoint` runs
 * right after the point is found, so the caller can add its own access rule before anything else.
 */
export async function validateDisposalIntake(
  repositories: {
    disposals: IDisposalRepository;
    wasteCategories: IWasteCategoryRepository;
  },
  input: DisposalIntakeInput,
  checkPoint?: (point: DisposalPoint) => void,
): Promise<DisposalIntake> {
  const now = Date.now();
  const disposedAt = input.disposedAt ?? new Date(now);

  if (disposedAt.getTime() > now + FUTURE_TOLERANCE_MS) {
    throw new AppError("Disposal date cannot be in the future", 400);
  }

  if (disposedAt.getTime() < now - MAX_BACKDATE_MS) {
    throw new AppError(
      `Disposal date cannot be more than ${MAX_BACKDATE_DAYS} days in the past`,
      400,
    );
  }

  const weightKg = roundWeight(input.weightKg);

  if (weightKg <= 0) {
    throw new AppError("Weight must be greater than zero", 400);
  }

  const point = await repositories.disposals.findPoint(input.collectionPointId);

  // A point that is not approved is invisible on the map, so it does not exist for disposals.
  if (!point || point.status !== CollectionPointStatus.APPROVED) {
    throw new AppError("Collection point not found", 404);
  }

  checkPoint?.(point);

  const category = await repositories.wasteCategories.findById(input.categoryId);

  if (!category) {
    throw new AppError("Waste category not found", 404);
  }

  const receptionStatus = await repositories.disposals.getPointCategoryReceptionStatus(
    point.id,
    category.id,
  );

  if (receptionStatus === "PAUSED") {
    throw new AppError("This collection point has paused reception for this waste category", 422);
  }

  if (receptionStatus === "NOT_ACCEPTED") {
    throw new AppError("This collection point does not accept this waste category", 422);
  }

  // BE-20: confirmed stock (minus withdrawals) already reached the category's capacityKg.
  if (receptionStatus === "FULL") {
    throw new AppError("Collection point capacity reached for this waste category", 422);
  }

  return { collectionPointId: point.id, categoryId: category.id, weightKg, disposedAt };
}
