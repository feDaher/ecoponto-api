import { AppError } from "../../../../shared/errors/AppError";
import type { CollectionPointSuggestionTopic } from "../../../../generated/prisma/enums";
import type { ICollectionPointSuggestionRepository } from "../repositories/ICollectionPointSuggestionRepository";

export class CreateCollectionPointSuggestionUseCase {
  constructor(private readonly repository: ICollectionPointSuggestionRepository) {}

  async execute(input: {
    collectionPointId: string;
    submittedById: string;
    topic: CollectionPointSuggestionTopic;
    message: string;
  }) {
    if (!(await this.repository.collectionPointExists(input.collectionPointId))) {
      throw new AppError("Collection point not found", 404);
    }
    return this.repository.create(input);
  }
}
