import {
  calculateMaterialStockKg,
  calculateOccupancyPercent,
  calculateOccupancyLevel,
} from "../../src/modules/materials/domain/rules/material-stock.rules";

describe("Material Stock Rules", () => {
  describe("calculateMaterialStockKg", () => {
    it("should subtract withdrawals from confirmed disposals", () => {
      expect(calculateMaterialStockKg(100, 30)).toBe(70);
    });

    it("should never return a negative stock", () => {
      expect(calculateMaterialStockKg(20, 50)).toBe(0);
    });

    it("should preserve three decimal places", () => {
      expect(calculateMaterialStockKg(10.555, 2.111)).toBe(8.444);
    });

    it("should reject negative weights", () => {
      expect(() => calculateMaterialStockKg(-10, 5)).toThrow();
    });
  });

  describe("calculateOccupancyPercent", () => {
    it("should calculate the occupancy percentage", () => {
      expect(calculateOccupancyPercent(90, 100)).toBe(90);
    });

    it("should return null when there is no capacity limit", () => {
      expect(calculateOccupancyPercent(90, null)).toBeNull();
    });

    it("should reject a zero capacity", () => {
      expect(() => calculateOccupancyPercent(10, 0)).toThrow();
    });
  });

  describe("calculateOccupancyLevel", () => {
    it("should return OK below 85%", () => {
      expect(calculateOccupancyLevel(80)).toBe("OK");
    });

    it("should return CRITICAL at 85%", () => {
      expect(calculateOccupancyLevel(85)).toBe("CRITICAL");
    });

    it("should return FULL at 100%", () => {
      expect(calculateOccupancyLevel(100)).toBe("FULL");
    });

    it("should return null without capacity", () => {
      expect(calculateOccupancyLevel(null)).toBeNull();
    });
  });
});
