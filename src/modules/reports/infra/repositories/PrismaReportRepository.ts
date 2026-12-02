import { prismaRead } from "../../../../config/prisma";
import type { Prisma } from "../../../../generated/prisma/client";
import { CollectionPointStatus, DisposalStatus } from "../../../../generated/prisma/enums";
import type { DisposalRaw, ReportFilter } from "../../domain/entities/Report";
import type {
  CategoryAggregate,
  CitizenReach,
  CategoryOption,
  DisposalQueryOptions,
  DisposalSearch,
  IReportRepository,
  PointAggregate,
  PointDetail,
} from "../../domain/repositories/IReportRepository";
import { toUtcRange } from "../../domain/rules/period-rules";

export class PrismaReportRepository implements IReportRepository {
  private buildWhere(
    filter: ReportFilter,
    categoryIds?: string[],
    search?: DisposalSearch,
  ): Prisma.DisposalRecordWhereInput {
    const { gte, lt } = toUtcRange(filter.from, filter.to);

    return {
      AND: [
        { disposedAt: { gte, lt } },
        { status: filter.status ?? DisposalStatus.CONFIRMED },
        ...(filter.categoryId ? [{ categoryId: filter.categoryId }] : []),
        ...(categoryIds ? [{ categoryId: { in: categoryIds } }] : []),
        ...(search ? [{ OR: this.searchConditions(search) }] : []),
        ...(filter.region
          ? [{ collectionPoint: { is: { city: { contains: filter.region } } } }]
          : []),
        ...(filter.collectorId
          ? [{ collectionPoint: { is: { collectorId: filter.collectorId } } }]
          : []),
      ],
    };
  }

  private searchConditions(search: DisposalSearch): Prisma.DisposalRecordWhereInput[] {
    const reference = search.term.replace(/^(MAN|DR)-/i, "").toLowerCase();

    return [
      { collectionPoint: { is: { name: { contains: search.term } } } },
      ...(search.categoryIds.length > 0 ? [{ categoryId: { in: search.categoryIds } }] : []),
      ...(reference.length >= 4
        ? [{ id: { startsWith: reference } }, { collectionId: { startsWith: reference } }]
        : []),
    ];
  }

  async listCategories(): Promise<CategoryOption[]> {
    const categories = await prismaRead.wasteCategory.findMany({
      select: { id: true, name: true },
    });

    return categories
      .map((category) => ({ id: category.id, name: category.name }))
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async listRegions(collectorId?: string): Promise<string[]> {
    const points = await prismaRead.collectionPoint.findMany({
      ...(collectorId ? { where: { collectorId } } : {}),
      distinct: ["city"],
      select: { city: true },
    });

    return points.map((point) => point.city);
  }

  async findDisposals(
    filter: ReportFilter,
    options?: DisposalQueryOptions,
  ): Promise<DisposalRaw[]> {
    const rows = await prismaRead.disposalRecord.findMany({
      where: this.buildWhere(filter, undefined, options?.search),
      include: {
        category: true,
        collectionPoint: { include: { geolocation: true } },
      },
      orderBy: { disposedAt: "desc" },
      ...(options?.skip !== undefined ? { skip: options.skip } : {}),
      ...(options?.take !== undefined ? { take: options.take } : {}),
    });

    return rows.map((row) => ({
      id: row.id,
      disposedAt: row.disposedAt,
      weightKg: Number(row.weightKg),
      pointsEarned: row.pointsEarned,
      status: row.status,
      collectionId: row.collectionId,
      categoryId: row.categoryId,
      categoryName: row.category.name,
      collectionPointId: row.collectionPointId,
      collectionPointName: row.collectionPoint.name,
      collectionPointAddress: row.collectionPoint.address,
      collectionPointCity: row.collectionPoint.city,
      neighborhood: row.collectionPoint.geolocation?.neighborhood ?? null,
      latitude: Number(row.collectionPoint.latitude),
      longitude: Number(row.collectionPoint.longitude),
    }));
  }

  async countDisposals(filter: ReportFilter, search?: DisposalSearch): Promise<number> {
    return prismaRead.disposalRecord.count({
      where: this.buildWhere(filter, undefined, search),
    });
  }

  async sumByCategory(filter: ReportFilter, categoryIds?: string[]): Promise<CategoryAggregate[]> {
    const groups = await prismaRead.disposalRecord.groupBy({
      by: ["categoryId"],
      where: this.buildWhere(filter, categoryIds),
      _sum: { weightKg: true, pointsEarned: true },
      _count: { _all: true },
    });

    if (!Array.isArray(groups)) return [];

    return groups.map((group) => ({
      categoryId: group.categoryId,
      disposals: group._count._all,
      weightKg: Number(group._sum.weightKg ?? 0),
      points: group._sum.pointsEarned ?? 0,
    }));
  }

  async sumByPoint(filter: ReportFilter, categoryIds?: string[]): Promise<PointAggregate[]> {
    const groups = await prismaRead.disposalRecord.groupBy({
      by: ["collectionPointId"],
      where: this.buildWhere(filter, categoryIds),
      _sum: { weightKg: true },
      _count: { _all: true },
    });

    if (!Array.isArray(groups)) return [];

    return groups.map((group) => ({
      collectionPointId: group.collectionPointId,
      disposals: group._count._all,
      weightKg: Number(group._sum.weightKg ?? 0),
    }));
  }

  async findPointsByIds(ids: string[]): Promise<PointDetail[]> {
    if (ids.length === 0) return [];

    const points = await prismaRead.collectionPoint.findMany({
      where: { id: { in: ids } },
      include: { geolocation: true },
    });

    return points.map((point) => ({
      id: point.id,
      name: point.name,
      address: point.address,
      city: point.city,
      neighborhood: point.geolocation?.neighborhood ?? null,
      latitude: Number(point.latitude),
      longitude: Number(point.longitude),
    }));
  }

  async countActivePoints(collectorId?: string): Promise<number> {
    return prismaRead.collectionPoint.count({
      where: { status: CollectionPointStatus.APPROVED, ...(collectorId ? { collectorId } : {}) },
    });
  }

  async countUsers(): Promise<number> {
    return prismaRead.user.count();
  }

  // One group per citizen who ever delivered (CONFIRMED) at the collector's points; the earliest
  // disposal tells whether the citizen is new in the period. Only counts leave this method.
  async countCitizensAtCollector(collectorId: string, from: Date, to: Date): Promise<CitizenReach> {
    const groups = await prismaRead.disposalRecord.groupBy({
      by: ["citizenId"],
      where: {
        status: DisposalStatus.CONFIRMED,
        // Anonymous donors (INT-10 counter receipts) are not citizens that can be counted.
        citizenId: { not: null },
        collectionPoint: { is: { collectorId } },
      },
      _min: { disposedAt: true },
    });

    if (!Array.isArray(groups)) return { total: 0, newInPeriod: 0 };

    const newInPeriod = groups.filter(({ _min }) => {
      const first = _min.disposedAt;
      return first !== null && first >= from && first < to;
    }).length;

    return { total: groups.length, newInPeriod };
  }

  async countNewUsers(from: Date, to: Date): Promise<number> {
    return prismaRead.user.count({
      where: {
        createdAt: {
          gte: from,
          lt: to,
        },
      },
    });
  }
}
