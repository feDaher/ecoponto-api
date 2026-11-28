export interface MaterialCategoryStock {
  categoryId: string;
  code: string;
  description: string | null;
  isAccepting: boolean;
  capacityKg: number | null;
  confirmedDisposalsKg: number;
  withdrawnKg: number;
}

export interface CollectionPointMaterials {
  collectorId: string;
  categories: MaterialCategoryStock[];
}

export interface CreateMaterialWithdrawalData {
  collectionPointId: string;
  categoryId: string;
  registeredById: string;
  weightKg: number;
  notes?: string;
}

export interface CreatedMaterialWithdrawal {
  id: string;
  collectionPointId: string;
  categoryId: string;
  weightKg: number;
  withdrawnAt: Date;
  registeredById: string | null;
  notes: string | null;
}

export interface IMaterialRepository {
  findPointMaterials(collectionPointId: string): Promise<CollectionPointMaterials | null>;

  createWithdrawal(data: CreateMaterialWithdrawalData): Promise<CreatedMaterialWithdrawal | null>;
}
