import type {
  CollectionPointSuggestion,
  SuggestionPage,
  SuggestionPageRequest,
} from "../entities/CollectionPointSuggestion";
import type {
  CollectionPointSuggestionStatus,
  CollectionPointSuggestionTopic,
} from "../../../../generated/prisma/enums";

export interface NewCollectionPointSuggestion {
  collectionPointId: string;
  submittedById: string;
  topic: CollectionPointSuggestionTopic;
  message: string;
}

export interface ICollectionPointSuggestionRepository {
  collectionPointExists(id: string): Promise<boolean>;
  create(input: NewCollectionPointSuggestion): Promise<CollectionPointSuggestion>;
  list(
    status: CollectionPointSuggestionStatus | undefined,
    page: SuggestionPageRequest,
  ): Promise<SuggestionPage>;
  resolve(id: string, adminId: string): Promise<CollectionPointSuggestion | null>;
}
