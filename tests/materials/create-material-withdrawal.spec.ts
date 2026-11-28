import { Role } from "../../src/generated/prisma/enums";

import { CreateMaterialWithdrawalUseCase } from "../../src/modules/materials/domain/use-cases/CreateMaterialWithdrawalUseCase";

import type {
  IMaterialRepository,
  CollectionPointMaterials,
  CreateMaterialWithdrawalData,
  CreatedMaterialWithdrawal,
} from "../../src/modules/materials/domain/repositories/IMaterialRepository";

const pointData: CollectionPointMaterials = {
  collectorId: "collector-1",
  categories: [
    {
      categoryId: "category-1",
      code: "PLASTIC",
      description: "Plástico",
      isAccepting: true,
      capacityKg: 100,
      confirmedDisposalsKg: 90.5,
      withdrawnKg: 20.125,
    },
  ],
};

function createRepository(point: CollectionPointMaterials | null) {
  const repository: jest.Mocked<IMaterialRepository> = {
    findPointMaterials: jest.fn().mockResolvedValue(point),

    createWithdrawal: jest.fn(
      async (data: CreateMaterialWithdrawalData): Promise<CreatedMaterialWithdrawal> => ({
        id: "withdrawal-1",
        collectionPointId: data.collectionPointId,
        categoryId: data.categoryId,
        weightKg: data.weightKg,
        withdrawnAt: new Date(),
        registeredById: data.registeredById,
        notes: data.notes ?? null,
      }),
    ),
  };

  return repository;
}

describe("CreateMaterialWithdrawalUseCase", () => {
  it("should register a valid withdrawal", async () => {
    const repository = createRepository(pointData);
    const useCase = new CreateMaterialWithdrawalUseCase(repository);

    const result = await useCase.execute({
      collectionPointId: "point-1",
      categoryId: "category-1",
      userId: "collector-1",
      userRole: Role.COLLECTOR,
      weightKg: 30,
      notes: "Retirada realizada",
    });

    expect(result.weightKg).toBe(30);
    expect(result.notes).toBe("Retirada realizada");
    expect(repository.createWithdrawal).toHaveBeenCalledTimes(1);
  });

  it("should reject a withdrawal greater than available stock", async () => {
    const repository = createRepository(pointData);
    const useCase = new CreateMaterialWithdrawalUseCase(repository);

    await expect(
      useCase.execute({
        collectionPointId: "point-1",
        categoryId: "category-1",
        userId: "collector-1",
        userRole: Role.COLLECTOR,
        weightKg: 71,
      }),
    ).rejects.toThrow("Withdrawal weight exceeds available stock");

    expect(repository.createWithdrawal).not.toHaveBeenCalled();
  });

  it("should reject another collector", async () => {
    const repository = createRepository(pointData);
    const useCase = new CreateMaterialWithdrawalUseCase(repository);

    await expect(
      useCase.execute({
        collectionPointId: "point-1",
        categoryId: "category-1",
        userId: "collector-2",
        userRole: Role.COLLECTOR,
        weightKg: 10,
      }),
    ).rejects.toThrow("You do not have permission to access this collection point");

    expect(repository.createWithdrawal).not.toHaveBeenCalled();
  });

  it("should allow an ADMIN to register a withdrawal", async () => {
    const repository = createRepository(pointData);
    const useCase = new CreateMaterialWithdrawalUseCase(repository);

    const result = await useCase.execute({
      collectionPointId: "point-1",
      categoryId: "category-1",
      userId: "admin-1",
      userRole: Role.ADMIN,
      weightKg: 10,
    });

    expect(result.weightKg).toBe(10);
  });

  it("should reject zero weight", async () => {
    const repository = createRepository(pointData);
    const useCase = new CreateMaterialWithdrawalUseCase(repository);

    await expect(
      useCase.execute({
        collectionPointId: "point-1",
        categoryId: "category-1",
        userId: "collector-1",
        userRole: Role.COLLECTOR,
        weightKg: 0,
      }),
    ).rejects.toThrow("Weight must be greater than zero");
  });

  it("should reject invalid decimal precision", async () => {
    const repository = createRepository(pointData);
    const useCase = new CreateMaterialWithdrawalUseCase(repository);

    await expect(
      useCase.execute({
        collectionPointId: "point-1",
        categoryId: "category-1",
        userId: "collector-1",
        userRole: Role.COLLECTOR,
        weightKg: 10.1234,
      }),
    ).rejects.toThrow("Weight must have at most 3 decimal places");
  });

  it("should return an error when the point does not exist", async () => {
    const repository = createRepository(null);
    const useCase = new CreateMaterialWithdrawalUseCase(repository);

    await expect(
      useCase.execute({
        collectionPointId: "point-invalid",
        categoryId: "category-1",
        userId: "collector-1",
        userRole: Role.COLLECTOR,
        weightKg: 10,
      }),
    ).rejects.toThrow("Collection point not found");
  });
});
