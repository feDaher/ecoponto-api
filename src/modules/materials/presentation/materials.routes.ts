import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";

import { authenticate } from "../../../middlewares/authenticate.middleware";
import { authorize } from "../../../middlewares/authorize.middleware";

import { createMaterialWithdrawal, getCollectionPointMaterials } from "./materials.controller";

export const materialsRoutes = Router();

/**
 * @openapi
 * /collection-points/{id}/materials:
 *   get:
 *     summary: Get material stock and occupancy by category
 *     tags: [Materials]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Material stock, capacity, occupancy and point totals
 *       401:
 *         description: Missing, invalid or expired token
 *       403:
 *         description: User is not the point owner or an administrator
 *       404:
 *         description: Collection point not found
 */
materialsRoutes.get(
  "/collection-points/:id/materials",
  authenticate,
  authorize(Role.COLLECTOR, Role.ADMIN),
  getCollectionPointMaterials,
);

/**
 * @openapi
 * /collection-points/{id}/materials/{categoryId}/withdrawals:
 *   post:
 *     summary: Register a material withdrawal
 *     tags: [Materials]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: categoryId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - weightKg
 *             properties:
 *               weightKg:
 *                 type: number
 *                 exclusiveMinimum: 0
 *               notes:
 *                 type: string
 *     responses:
 *       201:
 *         description: Withdrawal registered successfully
 *       400:
 *         description: Invalid weight or notes
 *       401:
 *         description: Missing, invalid or expired token
 *       403:
 *         description: User does not own the collection point
 *       404:
 *         description: Collection point or category not found
 *       422:
 *         description: Withdrawal exceeds available stock
 */
materialsRoutes.post(
  "/collection-points/:id/materials/:categoryId/withdrawals",
  authenticate,
  authorize(Role.COLLECTOR, Role.ADMIN),
  createMaterialWithdrawal,
);
