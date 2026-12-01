export const MATERIAL_OCCUPANCY_CRITICAL_PERCENT = 85;
export const MATERIAL_OCCUPANCY_FULL_PERCENT = 100;

export type MaterialOccupancyLevel = "OK" | "WARNING" | "CRITICAL" | "FULL";

function validateWeight(value: number, field: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${field} must be a valid non-negative number`);
  }
}

function roundKg(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

// Estoque = descartes confirmados - retiradas.
// O estoque nunca pode ficar negativo.
export function calculateMaterialStockKg(
  confirmedDisposalsKg: number,
  withdrawnKg: number,
): number {
  validateWeight(confirmedDisposalsKg, "Confirmed disposals");
  validateWeight(withdrawnKg, "Withdrawals");

  return roundKg(Math.max(0, confirmedDisposalsKg - withdrawnKg));
}

// Retorna null quando a categoria não possui limite definido.
export function calculateOccupancyPercent(
  stockKg: number,
  capacityKg: number | null,
): number | null {
  validateWeight(stockKg, "Stock");

  if (capacityKg === null) {
    return null;
  }

  if (!Number.isFinite(capacityKg) || capacityKg <= 0) {
    throw new Error("Capacity must be greater than zero");
  }

  return Number(((stockKg / capacityKg) * 100).toFixed(2));
}

// Classificação conforme os limites explicitamente definidos.
export function calculateOccupancyLevel(
  occupancyPercent: number | null,
): MaterialOccupancyLevel | null {
  if (occupancyPercent === null) {
    return null;
  }

  if (occupancyPercent >= MATERIAL_OCCUPANCY_FULL_PERCENT) {
    return "FULL";
  }

  if (occupancyPercent >= MATERIAL_OCCUPANCY_CRITICAL_PERCENT) {
    return "CRITICAL";
  }

  return "OK";
}
