import { prisma } from "../../../../config/prisma";
import type { Prisma } from "../../../../generated/prisma/client";
import {
  DisposalStatus,
  PointCategoryApprovalStatus,
  Role,
} from "../../../../generated/prisma/enums";
import type { Disposal, DisposalSummary } from "../../domain/entities/Disposal";
import type {
  CreateDisposalData,
  DisposalFilters,
  IDisposalRepository,
  ListDisposalsParams,
} from "../../domain/repositories/IDisposalRepository";

const baseInclude = {
  collectionPoint: {
    select: { id: true, name: true, city: true, address: true, collectorId: true },
  },
  category: { select: { id: true, name: true } },
} as const;

// Only the name of the citizen, never email/phone (data minimization).
const withCitizen = {
  ...baseInclude,
  citizen: { select: { id: true, name: true } },
} as const;

type DisposalRow = Omit<Disposal, "weightKg" | "citizen"> & {
  weightKg: { toString(): string };
  citizen?: { id: string; name: string } | null;
};

const toEntity = ({ weightKg, ...row }: DisposalRow): Disposal => ({
  ...row,
  weightKg: Number(weightKg.toString()),
});

function disposedAtRange({ from, to }: Pick<DisposalFilters, "from" | "to">) {
  return from || to ? { gte: from, lte: to } : undefined;
}

export class PrismaDisposalRepository implements IDisposalRepository {
  findPoint(id: string) {
    return prisma.collectionPoint.findUnique({
      where: { id },
      select: { id: true, collectorId: true, status: true },
    });
  }

  async isActiveCitizen(id: string): Promise<boolean> {
    const citizen = await prisma.user.findFirst({
      where: { id, role: Role.CITIZEN, isBlocked: false },
      select: { id: true },
    });

    return citizen !== null;
  }

  // A paused link stays in the point portfolio but cannot receive new disposals.
  // A link still awaiting administrator approval (BE-21) is not accepted either.
  async getPointCategoryReceptionStatus(pointId: string, categoryId: string) {
    const link = await prisma.pointCategory.findFirst({
      where: {
        pointId,
        categoryId,
        approvalStatus: PointCategoryApprovalStatus.APPROVED,
        category: {
          active: true,
        },
      },
      select: {
        isAccepting: true,
        capacityKg: true,
      },
    });

    if (!link) return "NOT_ACCEPTED" as const;

    if (!link.isAccepting) return "PAUSED" as const;

    // Categorias sem limite de capacidade continuam aceitando materiais.
    if (link.capacityKg === null || link.capacityKg === undefined) {
      return "ACCEPTING" as const;
    }

    const [disposals, withdrawals] = await Promise.all([
      prisma.disposalRecord.aggregate({
        where: {
          collectionPointId: pointId,
          categoryId,
          status: DisposalStatus.CONFIRMED,
        },
        _sum: {
          weightKg: true,
        },
      }),

      prisma.materialWithdrawal.aggregate({
        where: {
          collectionPointId: pointId,
          categoryId,
        },
        _sum: {
          weightKg: true,
        },
      }),
    ]);

    const confirmedKg = Number(disposals._sum.weightKg?.toString() ?? 0);

    const withdrawnKg = Number(withdrawals._sum.weightKg?.toString() ?? 0);

    // Comparação em gramas para evitar imprecisão decimal.
    const stockGrams = Math.max(0, Math.round((confirmedKg - withdrawnKg) * 1000));

    const capacityGrams = Math.round(Number(link.capacityKg.toString()) * 1000);

    if (stockGrams >= capacityGrams) {
      return "FULL" as const;
    }

    return "ACCEPTING" as const;
  }

  async create(data: CreateDisposalData) {
    const row = await prisma.disposalRecord.create({ data, include: baseInclude });
    return toEntity(row);
  }

  async findById(id: string) {
    const row = await prisma.disposalRecord.findUnique({ where: { id }, include: withCitizen });
    return row ? toEntity(row) : null;
  }

  async findMany({ citizenId, collectorId, filters, page, pageSize }: ListDisposalsParams) {
    const { status, categoryId, collectionPointId, from, to } = filters;

    const where: Prisma.DisposalRecordWhereInput = {
      ...(citizenId ? { citizenId } : {}),
      ...(collectorId ? { collectionPoint: { collectorId } } : {}),
      ...(status ? { status } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(collectionPointId ? { collectionPointId } : {}),
      ...(from || to ? { disposedAt: disposedAtRange({ from, to }) } : {}),
    };

    const [rows, total] = await Promise.all([
      prisma.disposalRecord.findMany({
        where,
        include: collectorId ? withCitizen : baseInclude,
        orderBy: [{ disposedAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.disposalRecord.count({ where }),
    ]);

    return {
      items: rows.map(toEntity),
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async transitionFromPending(id: string, data: { status: DisposalStatus; pointsEarned: number }) {
    const result = await prisma.disposalRecord.updateMany({
      where: { id, status: DisposalStatus.PENDING },
      data,
    });

    return result.count > 0;
  }

  async summarizeConfirmedByCitizen(
    citizenId: string,
    range: { from?: Date; to?: Date },
  ): Promise<DisposalSummary> {
    // Primary client on purpose: the citizen may have just logged a disposal (no replica lag).
    const groups = await prisma.disposalRecord.groupBy({
      by: ["categoryId"],
      where: {
        citizenId,
        status: DisposalStatus.CONFIRMED,
        ...(range.from || range.to ? { disposedAt: disposedAtRange(range) } : {}),
      },
      _sum: { weightKg: true, pointsEarned: true },
      _count: { _all: true },
    });

    const categories = await prisma.wasteCategory.findMany({
      where: { id: { in: groups.map((group) => group.categoryId) } },
      select: { id: true, name: true },
    });
    const names = new Map(categories.map((category) => [category.id, category.name]));

    const byCategory = groups
      .map((group) => ({
        categoryId: group.categoryId,
        categoryName: names.get(group.categoryId) ?? "UNKNOWN",
        disposals: group._count._all,
        weightKg: Math.round(Number(group._sum.weightKg?.toString() ?? 0) * 1000) / 1000,
        points: group._sum.pointsEarned ?? 0,
      }))
      .sort((a, b) => b.weightKg - a.weightKg);

    return {
      totalDisposals: byCategory.reduce((sum, item) => sum + item.disposals, 0),
      totalWeightKg:
        Math.round(byCategory.reduce((sum, item) => sum + item.weightKg, 0) * 1000) / 1000,
      totalPoints: byCategory.reduce((sum, item) => sum + item.points, 0),
      byCategory,
    };
  }
}
