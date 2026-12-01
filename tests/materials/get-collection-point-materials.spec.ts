import { Role } from "../../src/generated/prisma/enums";

import { GetCollectionPointMaterialsUseCase } from "../../src/modules/materials/domain/use-cases/GetCollectionPointMaterialsUseCase";

import type {
  IMaterialRepository,
  CollectionPointMaterials,
} from "../../src/modules/materials/domain/repositories/IMaterialRepository";

function createUseCase(point: CollectionPointMaterials | null) {
  const repository: IMaterialRepository = {
    findPointMaterials: async () => point,

    createWithdrawal: async (data) => ({
      id: "withdrawal-1",
      collectionPointId: data.collectionPointId,
      categoryId: data.categoryId,
      weightKg: data.weightKg,
      withdrawnAt: new Date(),
      registeredById: data.registeredById,
      notes: data.notes ?? null,
    }),
  };

  return new GetCollectionPointMaterialsUseCase(repository);
}

const pointData: CollectionPointMaterials = {
  collectorId: "collector-1",
  categories: [
    {
      categoryId: "category-1",
      code: "PLASTIC",
      description: "Plástico",
      isAccepting: true,
      capacityKg: 100,
      confirmedDisposalsKg: 90,
      withdrawnKg: 0,
    },
    {
      categoryId: "category-2",
      code: "PAPER",
      description: "Papel",
      isAccepting: true,
      capacityKg: 100,
      confirmedDisposalsKg: 50,
      withdrawnKg: 0,
    },
  ],
};

describe("GetCollectionPointMaterialsUseCase", () => {
  it("should calculate stock and occupancy by category", async () => {
    const useCase = createUseCase(pointData);

    const result = await useCase.execute({
      collectionPointId: "point-1",
      userId: "collector-1",
      userRole: Role.COLLECTOR,
    });

    expect(result.categories[0].stockKg).toBe(90);
    expect(result.categories[0].occupancyPercent).toBe(90);
    expect(result.categories[0].level).toBe("CRITICAL");

    expect(result.categories[1].stockKg).toBe(50);
    expect(result.categories[1].occupancyPercent).toBe(50);
    expect(result.categories[1].level).toBe("OK");
  });

  it("should calculate the collection point totals", async () => {
    const useCase = createUseCase(pointData);

    const result = await useCase.execute({
      collectionPointId: "point-1",
      userId: "collector-1",
      userRole: Role.COLLECTOR,
    });

    expect(result.totals.capacityKg).toBe(200);
    expect(result.totals.stockKg).toBe(140);
    expect(result.totals.occupancyPercent).toBe(70);
    expect(result.totals.criticalCount).toBe(1);
  });

  it("should allow ADMIN to access the point", async () => {
    const useCase = createUseCase(pointData);

    const result = await useCase.execute({
      collectionPointId: "point-1",
      userId: "admin-1",
      userRole: Role.ADMIN,
    });

    expect(result.categories).toHaveLength(2);
  });

  it("should reject another collector", async () => {
    const useCase = createUseCase(pointData);

    await expect(
      useCase.execute({
        collectionPointId: "point-1",
        userId: "collector-2",
        userRole: Role.COLLECTOR,
      }),
    ).rejects.toThrow("You do not have permission to access this collection point");
  });

  it("should return an error when the point does not exist", async () => {
    const useCase = createUseCase(null);

    await expect(
      useCase.execute({
        collectionPointId: "point-invalid",
        userId: "collector-1",
        userRole: Role.COLLECTOR,
      }),
    ).rejects.toThrow("Collection point not found");
  });
});
