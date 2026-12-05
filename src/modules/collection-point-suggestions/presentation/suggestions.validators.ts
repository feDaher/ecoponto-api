import { z } from "zod";
import {
  CollectionPointSuggestionStatus,
  CollectionPointSuggestionTopic,
} from "../../../generated/prisma/enums";

export const suggestionPointParamsSchema = z.strictObject({ id: z.uuid() });
export const suggestionIdParamsSchema = z.strictObject({ id: z.uuid() });

export const createSuggestionSchema = z.strictObject({
  topic: z.enum(CollectionPointSuggestionTopic),
  message: z.string().trim().min(1).max(1000),
});

export const listSuggestionsQuerySchema = z.strictObject({
  status: z.enum(CollectionPointSuggestionStatus).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
});

export type ListSuggestionsQuery = z.infer<typeof listSuggestionsQuerySchema>;
