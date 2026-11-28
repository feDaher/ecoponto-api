import type { Request, Response } from "express";

import { PrismaMaterialRepository } from "../infra/repositories/PrismaMaterialRepository";

import { GetCollectionPointMaterialsUseCase } from "../domain/use-cases/GetCollectionPointMaterialsUseCase";

import { CreateMaterialWithdrawalUseCase } from "../domain/use-cases/CreateMaterialWithdrawalUseCase";

const materialRepository = new PrismaMaterialRepository();

const getMaterialsUseCase = new GetCollectionPointMaterialsUseCase(materialRepository);

const createWithdrawalUseCase = new CreateMaterialWithdrawalUseCase(materialRepository);

export async function getCollectionPointMaterials(req: Request, res: Response) {
  const { id } = req.params;

  const result = await getMaterialsUseCase.execute({
    collectionPointId: Array.isArray(id) ? id[0] : id,
    userId: req.user!.id,
    userRole: req.user!.role,
  });

  res.status(200).json(result);
}

export async function createMaterialWithdrawal(req: Request, res: Response) {
  const { id, categoryId } = req.params;

  const body = (req.body ?? {}) as {
    weightKg: number;
    notes?: string;
  };

  const result = await createWithdrawalUseCase.execute({
    collectionPointId: Array.isArray(id) ? id[0] : id,
    categoryId: Array.isArray(categoryId) ? categoryId[0] : categoryId,
    userId: req.user!.id,
    userRole: req.user!.role,
    weightKg: body.weightKg,
    notes: body.notes,
  });

  res.status(201).json(result);
}
