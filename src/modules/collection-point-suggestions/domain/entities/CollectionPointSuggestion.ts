import {
  CollectionPointSuggestionStatus,
  CollectionPointSuggestionTopic,
} from "../../../../generated/prisma/enums";

export interface CollectionPointSuggestion {
  id: string;
  collectionPointId: string;
  topic: CollectionPointSuggestionTopic;
  message: string;
  status: CollectionPointSuggestionStatus;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
  submittedBy: { id: string; name: string } | null;
  resolvedBy: { id: string; name: string } | null;
  collectionPoint: { id: string; name: string };
}

export interface SuggestionPageRequest {
  limit: number;
  offset: number;
}

export interface SuggestionPage {
  items: CollectionPointSuggestion[];
  total: number;
}
