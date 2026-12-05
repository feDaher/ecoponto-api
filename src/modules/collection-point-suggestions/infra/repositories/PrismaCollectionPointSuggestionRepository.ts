import { prisma } from "../../../../config/prisma";
import type { Prisma } from "../../../../generated/prisma/client";
import {
  CollectionPointSuggestionStatus,
  type CollectionPointSuggestionStatus as SuggestionStatus,
} from "../../../../generated/prisma/enums";
import type {
  CollectionPointSuggestion,
  SuggestionPageRequest,
} from "../../domain/entities/CollectionPointSuggestion";
import type {
  ICollectionPointSuggestionRepository,
  NewCollectionPointSuggestion,
} from "../../domain/repositories/ICollectionPointSuggestionRepository";

const suggestionSelect = {
  id: true,
  collectionPointId: true,
  topic: true,
  message: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  resolvedAt: true,
  submittedBy: { select: { id: true, name: true } },
  resolvedBy: { select: { id: true, name: true } },
  collectionPoint: { select: { id: true, name: true } },
} satisfies Prisma.CollectionPointSuggestionSelect;

type SuggestionRow = Prisma.CollectionPointSuggestionGetPayload<{
  select: typeof suggestionSelect;
}>;

function toSuggestion(row: SuggestionRow): CollectionPointSuggestion {
  return row;
}

export class PrismaCollectionPointSuggestionRepository implements ICollectionPointSuggestionRepository {
  async collectionPointExists(id: string) {
    return (
      (await prisma.collectionPoint.findUnique({ where: { id }, select: { id: true } })) !== null
    );
  }

  async create(input: NewCollectionPointSuggestion) {
    const row = await prisma.collectionPointSuggestion.create({
      data: input,
      select: suggestionSelect,
    });
    return toSuggestion(row);
  }

  async list(status: SuggestionStatus | undefined, { limit, offset }: SuggestionPageRequest) {
    const where = status ? { status } : {};
    const [rows, total] = await Promise.all([
      prisma.collectionPointSuggestion.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit,
        skip: offset,
        select: suggestionSelect,
      }),
      prisma.collectionPointSuggestion.count({ where }),
    ]);
    return { items: rows.map(toSuggestion), total };
  }

  async resolve(id: string, adminId: string) {
    const existing = await prisma.collectionPointSuggestion.findUnique({
      where: { id },
      select: suggestionSelect,
    });
    if (!existing) return null;
    if (existing.status === CollectionPointSuggestionStatus.RESOLVED) return toSuggestion(existing);

    const row = await prisma.collectionPointSuggestion.update({
      where: { id },
      data: {
        status: CollectionPointSuggestionStatus.RESOLVED,
        resolvedById: adminId,
        resolvedAt: new Date(),
      },
      select: suggestionSelect,
    });
    return toSuggestion(row);
  }
}
