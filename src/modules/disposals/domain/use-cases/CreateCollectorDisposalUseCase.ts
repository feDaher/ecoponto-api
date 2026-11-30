import { CollectionPointStatus } from "../../../../generated/prisma/enums";
import { AppError } from "../../../../shared/errors/AppError";
import type { IWasteCategoryRepository } from "../../../waste-categories/domain/repositories/IWasteCategoryRepository";
import { roundWeight } from "../rules/points-rules";
import type { IDisposalRepository } from "../repositories/IDisposalRepository";

export interface CreateCollectorDisposalInput {
  collectorId: string;
  citizenId?: string | null;
  donorName?: string | null;
  destination?: string | null;
  collectionPointId: string;
  categoryId: string;
  weightKg: number;
  disposedAt?: Date;
}

const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;
const MAX_BACKDATE_DAYS = 30;
const MAX_BACKDATE_MS = MAX_BACKDATE_DAYS * 24 * 60 * 60 * 1000;

export class CreateCollectorDisposalUseCase {
  constructor(
    private readonly disposalRepository: IDisposalRepository,
    private readonly wasteCategoryRepository: IWasteCategoryRepository,
  ) {}

  async execute(input: CreateCollectorDisposalInput) {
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

    const point = await this.disposalRepository.findPoint(input.collectionPointId);

    if (!point || point.status !== CollectionPointStatus.APPROVED) {
      throw new AppError("Collection point not found", 404);
    }

    if (point.collectorId !== input.collectorId) {
      throw new AppError("You do not manage this collection point", 403);
    }

    const category = await this.wasteCategoryRepository.findById(input.categoryId);

    if (!category) {
      throw new AppError("Waste category not found", 404);
    }

    const receptionStatus = await this.disposalRepository.getPointCategoryReceptionStatus(
      point.id,
      category.id,
    );

    if (receptionStatus === "PAUSED") {
      throw new AppError("This collection point has paused reception for this waste category", 422);
    }

    if (receptionStatus === "NOT_ACCEPTED") {
      throw new AppError("This collection point does not accept this waste category", 422);
    }

    if (input.citizenId && !(await this.disposalRepository.findCitizen(input.citizenId))) {
      throw new AppError("Citizen not found", 404);
    }

    const donorName = input.donorName?.trim() || null;
    const destination = input.destination?.trim() || null;

    return this.disposalRepository.create({
      citizenId: input.citizenId ?? null,
      donorName,
      destination,
      collectionPointId: point.id,
      categoryId: category.id,
      weightKg,
      disposedAt,
    });
  }
}
