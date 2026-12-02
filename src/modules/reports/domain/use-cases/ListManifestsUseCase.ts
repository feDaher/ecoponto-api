import { enrich, matchesCategory } from "../catalog/CategoryCatalog";
import type { DisposalRaw, ManifestRow, Paged, ReportFilter } from "../entities/Report";
import type { DisposalSearch, IReportRepository } from "../repositories/IReportRepository";
import { round } from "../rules/number-rules";
import { assertValidPeriod } from "../rules/period-rules";

export class ListManifestsUseCase {
  constructor(private readonly repository: IReportRepository) {}

  async execute(filter: ReportFilter, page = 1, pageSize = 5): Promise<Paged<ManifestRow>> {
    assertValidPeriod(filter.from, filter.to);

    const search = await this.resolveSearch(filter.search);
    const total = await this.repository.countDisposals(filter, search);
    const disposals = await this.repository.findDisposals(filter, {
      skip: (page - 1) * pageSize,
      take: pageSize,
      ...(search ? { search } : {}),
    });

    return {
      items: disposals.map((disposal) => this.toManifestRow(disposal)),
      page,
      pageSize,
      total,
      totalPages: pageSize > 0 ? Math.ceil(total / pageSize) : 0,
    };
  }

  private async resolveSearch(term?: string): Promise<DisposalSearch | undefined> {
    if (!term) return undefined;

    const categories = await this.repository.listCategories();
    return {
      term,
      categoryIds: categories
        .filter((category) => matchesCategory(category.name, term))
        .map((category) => category.id),
    };
  }

  private toManifestRow(disposal: DisposalRaw): ManifestRow {
    const enrichment = enrich(disposal.categoryName);
    const reference = disposal.collectionId
      ? `MAN-${disposal.collectionId.slice(0, 8).toUpperCase()}`
      : `DR-${disposal.id.slice(0, 8).toUpperCase()}`;

    return {
      protocol: reference,
      disposedAt: disposal.disposedAt.toISOString(),
      collectionPointName: disposal.collectionPointName,
      categoryName: disposal.categoryName,
      categoryDisplayName: enrichment.displayName,
      weightKg: round(disposal.weightKg, 3),
      pointsEarned: disposal.pointsEarned,
      destinador: enrichment.destinador,
      status: disposal.status,
    };
  }
}
