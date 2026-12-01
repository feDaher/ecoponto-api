import { DisposalStatus, PointCategoryApprovalStatus } from "../../../../generated/prisma/enums";

import { prisma } from "../../../../config/prisma";

import type {
  CollectionPointMaterials,
  CreateMaterialWithdrawalData,
  CreatedMaterialWithdrawal,
  IMaterialRepository,
  MaterialCategoryStock,
} from "../../domain/repositories/IMaterialRepository";

export class PrismaMaterialRepository implements IMaterialRepository {
  async findPointMaterials(collectionPointId: string): Promise<CollectionPointMaterials | null> {
    const point = await prisma.collectionPoint.findUnique({
      where: { id: collectionPointId },
      select: {
        collectorId: true,
        categories: {
          where: {
            approvalStatus: PointCategoryApprovalStatus.APPROVED,
            category: {
              active: true,
            },
          },
          select: {
            categoryId: true,
            capacityKg: true,
            isAccepting: true,
            category: {
              select: {
                id: true,
                name: true,
                description: true,
              },
            },
          },
        },
      },
    });

    if (!point) {
      return null;
    }

    const [disposalGroups, withdrawalGroups] = await Promise.all([
      prisma.disposalRecord.groupBy({
        by: ["categoryId"],
        where: {
          collectionPointId,
          status: DisposalStatus.CONFIRMED,
        },
        _sum: {
          weightKg: true,
        },
      }),

      prisma.materialWithdrawal.groupBy({
        by: ["categoryId"],
        where: {
          collectionPointId,
        },
        _sum: {
          weightKg: true,
        },
      }),
    ]);

    const disposalsByCategory = new Map(
      disposalGroups.map((group) => [
        group.categoryId,
        Number(group._sum.weightKg?.toString() ?? 0),
      ]),
    );

    const withdrawalsByCategory = new Map(
      withdrawalGroups.map((group) => [
        group.categoryId,
        Number(group._sum.weightKg?.toString() ?? 0),
      ]),
    );

    const categories: MaterialCategoryStock[] = point.categories.map((item) => ({
      categoryId: item.categoryId,
      code: item.category.name,
      description: item.category.description,
      isAccepting: item.isAccepting,
      capacityKg: item.capacityKg === null ? null : Number(item.capacityKg.toString()),
      confirmedDisposalsKg: disposalsByCategory.get(item.categoryId) ?? 0,
      withdrawnKg: withdrawalsByCategory.get(item.categoryId) ?? 0,
    }));

    return {
      collectorId: point.collectorId,
      categories,
    };
  }

  async createWithdrawal(
    data: CreateMaterialWithdrawalData,
  ): Promise<CreatedMaterialWithdrawal | null> {
    return prisma.$transaction(
      async (tx) => {
        // Bloqueia a categoria até o encerramento da transação.
        // Outras retiradas da mesma categoria precisarão aguardar.
        const lockedCategory = await tx.$queryRaw<Array<{ pointId: string }>>`
          SELECT \`pointId\`
          FROM \`PointCategory\`
          WHERE \`pointId\` = ${data.collectionPointId}
            AND \`categoryId\` = ${data.categoryId}
          FOR UPDATE
        `;

        if (lockedCategory.length === 0) {
          return null;
        }

        // Confere novamente se a categoria continua aprovada e ativa.
        const acceptedCategory = await tx.pointCategory.findFirst({
          where: {
            pointId: data.collectionPointId,
            categoryId: data.categoryId,
            approvalStatus: PointCategoryApprovalStatus.APPROVED,
            category: {
              active: true,
            },
          },
          select: {
            categoryId: true,
          },
        });

        if (!acceptedCategory) {
          return null;
        }

        // Recalcula o estoque dentro da transação.
        const [disposals, withdrawals] = await Promise.all([
          tx.disposalRecord.aggregate({
            where: {
              collectionPointId: data.collectionPointId,
              categoryId: data.categoryId,
              status: DisposalStatus.CONFIRMED,
            },
            _sum: {
              weightKg: true,
            },
          }),

          tx.materialWithdrawal.aggregate({
            where: {
              collectionPointId: data.collectionPointId,
              categoryId: data.categoryId,
            },
            _sum: {
              weightKg: true,
            },
          }),
        ]);

        const confirmedKg = Number(disposals._sum.weightKg?.toString() ?? 0);

        const withdrawnKg = Number(withdrawals._sum.weightKg?.toString() ?? 0);

        const availableGrams = Math.max(0, Math.round((confirmedKg - withdrawnKg) * 1000));

        const requestedGrams = Math.round(data.weightKg * 1000);

        // Impede que uma retirada ultrapasse o estoque atualizado.
        if (requestedGrams > availableGrams) {
          return null;
        }

        const withdrawal = await tx.materialWithdrawal.create({
          data: {
            collectionPointId: data.collectionPointId,
            categoryId: data.categoryId,
            registeredById: data.registeredById,
            weightKg: data.weightKg,
            notes: data.notes,
          },
        });

        return {
          id: withdrawal.id,
          collectionPointId: withdrawal.collectionPointId,
          categoryId: withdrawal.categoryId,
          weightKg: Number(withdrawal.weightKg.toString()),
          withdrawnAt: withdrawal.withdrawnAt,
          registeredById: withdrawal.registeredById,
          notes: withdrawal.notes,
        };
      },
      {
        isolationLevel: "ReadCommitted",
      },
    );
  }
}
