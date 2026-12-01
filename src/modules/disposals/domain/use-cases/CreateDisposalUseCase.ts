import type { IWasteCategoryRepository } from "../../../waste-categories/domain/repositories/IWasteCategoryRepository";
import type { IDisposalRepository } from "../repositories/IDisposalRepository";
import { validateDisposalIntake } from "./disposal-intake";

export { MAX_BACKDATE_DAYS } from "./disposal-intake";

export interface CreateDisposalInput {
  citizenId: string;
  collectionPointId: string;
  categoryId: string;
  weightKg: number;
  disposedAt?: Date;
}

export class CreateDisposalUseCase {
  constructor(
    private readonly disposalRepository: IDisposalRepository,
    private readonly wasteCategoryRepository: IWasteCategoryRepository,
  ) {}

  async execute(input: CreateDisposalInput) {
    const intake = await validateDisposalIntake(
      { disposals: this.disposalRepository, wasteCategories: this.wasteCategoryRepository },
      input,
    );

    // Starts PENDING with 0 points: points only exist once the collector confirms the delivery.
    return this.disposalRepository.create({ citizenId: input.citizenId, ...intake });
  }
}
