import type { Request, Response } from "express";
import { CreateCollectionPointSuggestionUseCase } from "../domain/use-cases/CreateCollectionPointSuggestionUseCase";
import { ListCollectionPointSuggestionsUseCase } from "../domain/use-cases/ListCollectionPointSuggestionsUseCase";
import { ResolveCollectionPointSuggestionUseCase } from "../domain/use-cases/ResolveCollectionPointSuggestionUseCase";
import { PrismaCollectionPointSuggestionRepository } from "../infra/repositories/PrismaCollectionPointSuggestionRepository";
import type { ListSuggestionsQuery } from "./suggestions.validators";

const repository = new PrismaCollectionPointSuggestionRepository();
const createUseCase = new CreateCollectionPointSuggestionUseCase(repository);
const listUseCase = new ListCollectionPointSuggestionsUseCase(repository);
const resolveUseCase = new ResolveCollectionPointSuggestionUseCase(repository);

export async function createSuggestion(req: Request, res: Response) {
  const suggestion = await createUseCase.execute({
    collectionPointId: String(req.params.id),
    submittedById: req.user!.id,
    topic: req.body.topic,
    message: req.body.message,
  });
  res.locals.auditResourceId = suggestion.id;
  res.status(201).json(suggestion);
}

export async function listSuggestions(req: Request, res: Response) {
  const { status, limit, offset } = req.query as unknown as ListSuggestionsQuery;
  const page = await listUseCase.execute(status, { limit, offset });
  res.setHeader("X-Total-Count", String(page.total));
  res.status(200).json(page.items);
}

export async function resolveSuggestion(req: Request, res: Response) {
  const suggestion = await resolveUseCase.execute(String(req.params.id), req.user!.id);
  res.locals.auditResourceId = suggestion.id;
  res.status(200).json(suggestion);
}
