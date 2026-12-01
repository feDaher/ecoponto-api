import { z } from "zod";
import { DisposalStatus, ReceiptDestination } from "../../../generated/prisma/enums";
import { MAX_WEIGHT_KG } from "../domain/rules/points-rules";

const id = z.string().trim().min(1).max(191);

export const createDisposalSchema = z.strictObject({
  collectionPointId: id,
  categoryId: id,
  weightKg: z.number().min(0.001).max(MAX_WEIGHT_KG),
  disposedAt: z.coerce.date().optional(),
});

// Counter receipt (INT-10): a registered citizen (citizenId) or an anonymous donor (optional
// donorName), never both. A blank donorName counts as not sent.
export const createCollectorDisposalSchema = z
  .strictObject({
    collectionPointId: id,
    categoryId: id,
    weightKg: z.number().min(0.001).max(MAX_WEIGHT_KG),
    disposedAt: z.coerce.date().optional(),
    citizenId: id.optional(),
    donorName: z
      .string()
      .trim()
      .max(191)
      .transform((name) => name.replace(/\s+/g, " ") || undefined)
      .optional(),
    destination: z.enum(ReceiptDestination).optional(),
  })
  .refine((body) => !(body.citizenId && body.donorName), {
    message: "Send citizenId or donorName, not both",
    path: ["donorName"],
  });

export const updateDisposalStatusSchema = z.strictObject({
  status: z.enum([DisposalStatus.CONFIRMED, DisposalStatus.CANCELLED]),
});

const dateRange = {
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
};

const rangeIsValid = (data: { from?: Date; to?: Date }) =>
  !data.from || !data.to || data.from <= data.to;
const rangeMessage = { message: "'from' must be before or equal to 'to'" };

export const listDisposalsQuerySchema = z
  .strictObject({
    status: z.enum(DisposalStatus).optional(),
    categoryId: id.optional(),
    collectionPointId: id.optional(),
    ...dateRange,
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine(rangeIsValid, rangeMessage);

export const summaryQuerySchema = z.strictObject(dateRange).refine(rangeIsValid, rangeMessage);
