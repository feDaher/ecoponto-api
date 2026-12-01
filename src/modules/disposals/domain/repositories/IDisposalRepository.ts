import type { DisposalStatus, ReceiptDestination } from "../../../../generated/prisma/enums";
import type { Disposal, DisposalPoint, DisposalSummary, Paginated } from "../entities/Disposal";

export interface CreateDisposalData {
  citizenId: string | null;
  donorName?: string | null;
  destination?: ReceiptDestination | null;
  collectionPointId: string;
  categoryId: string;
  weightKg: number;
  disposedAt: Date;
}

export type PointCategoryReceptionStatus = "ACCEPTING" | "PAUSED" | "NOT_ACCEPTED" | "FULL";

export interface DisposalFilters {
  status?: DisposalStatus;
  categoryId?: string;
  collectionPointId?: string;
  from?: Date;
  to?: Date;
}

export interface ListDisposalsParams {
  // Exactly one scope is set by the use case: the citizen's own history or the collector's points.
  citizenId?: string;
  collectorId?: string;
  filters: DisposalFilters;
  page: number;
  pageSize: number;
}

export interface IDisposalRepository {
  findPoint(id: string): Promise<DisposalPoint | null>;
  /** True for an existing, not blocked CITIZEN account. */
  isActiveCitizen(id: string): Promise<boolean>;
  getPointCategoryReceptionStatus(
    pointId: string,
    categoryId: string,
  ): Promise<PointCategoryReceptionStatus>;
  create(data: CreateDisposalData): Promise<Disposal>;
  findById(id: string): Promise<Disposal | null>;
  findMany(params: ListDisposalsParams): Promise<Paginated<Disposal>>;
  // Only PENDING records can change. Returns false when it was no longer PENDING (race-safe).
  transitionFromPending(
    id: string,
    data: { status: DisposalStatus; pointsEarned: number },
  ): Promise<boolean>;
  summarizeConfirmedByCitizen(
    citizenId: string,
    range: { from?: Date; to?: Date },
  ): Promise<DisposalSummary>;
}
