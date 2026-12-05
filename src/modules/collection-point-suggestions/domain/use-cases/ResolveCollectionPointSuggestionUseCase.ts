import { AppError } from "../../../../shared/errors/AppError";
import type { ICollectionPointSuggestionRepository } from "../repositories/ICollectionPointSuggestionRepository";

export class ResolveCollectionPointSuggestionUseCase {
  constructor(private readonly repository: ICollectionPointSuggestionRepository) {}

  async execute(id: string, adminId: string) {
    const suggestion = await this.repository.resolve(id, adminId);
    if (!suggestion) throw new AppError("Suggestion not found", 404);
    return suggestion;
  }
}
