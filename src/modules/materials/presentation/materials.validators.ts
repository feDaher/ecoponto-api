import { z } from "zod";

export const WITHDRAWAL_NOTES_MAX = 500;
// A withdrawal empties a whole bay (truck pickup), so it can be far above one disposal (1000 kg).
export const MAX_WITHDRAWAL_KG = 100_000;

const hasAtMostThreeDecimals = (value: number) =>
  Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6;

// Grams precision, like the Decimal(10,3) column.
export const createMaterialWithdrawalSchema = z.strictObject({
  weightKg: z
    .number()
    .positive()
    .max(MAX_WITHDRAWAL_KG)
    .refine(hasAtMostThreeDecimals, { message: "weightKg aceita no máximo três casas decimais" }),
  notes: z
    .string()
    .trim()
    .max(WITHDRAWAL_NOTES_MAX)
    .transform((notes) => notes || undefined)
    .optional(),
});

export type CreateMaterialWithdrawalBody = z.infer<typeof createMaterialWithdrawalSchema>;
