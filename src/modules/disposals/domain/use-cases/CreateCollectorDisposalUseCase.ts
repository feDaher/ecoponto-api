import type { ReceiptDestination } from "../../../../generated/prisma/enums";
import { AppError } from "../../../../shared/errors/AppError";
import { assertOwner, type Principal } from "../../../../shared/security/access-policy";
import type { IWasteCategoryRepository } from "../../../waste-categories/domain/repositories/IWasteCategoryRepository";
import type { IDisposalRepository } from "../repositories/IDisposalRepository";
import { validateDisposalIntake } from "./disposal-intake";

export interface CreateCollectorDisposalInput {
  collector: Principal;
  collectionPointId: string;
  categoryId: string;
  weightKg: number;
  disposedAt?: Date;
  /** Registered donor: the disposal goes to their history and can earn points. */
  citizenId?: string;
  /** Unregistered donor: optional name printed on the receipt. Never together with citizenId. */
  donorName?: string;
  destination?: ReceiptDestination;
}

/**
 * Counter receipt (INT-10): the collector logs a delivery received at their own point, for a
 * registered citizen or an anonymous donor. Same rules as a citizen's log, and it also starts
 * PENDING with 0 points: the confirmation (PATCH /disposals/:id/status) is what credits points.
 */
export class CreateCollectorDisposalUseCase {
  constructor(
    private readonly disposalRepository: IDisposalRepository,
    private readonly wasteCategoryRepository: IWasteCategoryRepository,
  ) {}

  async execute(input: CreateCollectorDisposalInput) {
    if (input.citizenId && input.donorName) {
      throw new AppError("Send citizenId or donorName, not both", 400);
    }

    const intake = await validateDisposalIntake(
      { disposals: this.disposalRepository, wasteCategories: this.wasteCategoryRepository },
      input,
      (point) =>
        assertOwner(
          input.collector,
          point.collectorId,
          "You can only register receipts at your own collection points",
        ),
    );

    if (input.citizenId && !(await this.disposalRepository.isActiveCitizen(input.citizenId))) {
      throw new AppError("Citizen not found", 404);
    }

    return this.disposalRepository.create({
      ...intake,
      citizenId: input.citizenId ?? null,
      donorName: input.donorName || null,
      destination: input.destination ?? null,
    });
  }
}
