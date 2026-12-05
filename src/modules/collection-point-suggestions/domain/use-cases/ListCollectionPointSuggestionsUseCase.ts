import type { CollectionPointSuggestionStatus } from "../../../../generated/prisma/enums";
import type { SuggestionPageRequest } from "../entities/CollectionPointSuggestion";
import type { ICollectionPointSuggestionRepository } from "../repositories/ICollectionPointSuggestionRepository";

export class ListCollectionPointSuggestionsUseCase {
  constructor(private readonly repository: ICollectionPointSuggestionRepository) {}

  execute(status: CollectionPointSuggestionStatus | undefined, page: SuggestionPageRequest) {
    return this.repository.list(status, page);
  }
}
