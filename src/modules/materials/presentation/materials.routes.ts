import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";

import { authenticate } from "../../../middlewares/authenticate.middleware";
import { authorize } from "../../../middlewares/authorize.middleware";
import { validate } from "../../../middlewares/validate.middleware";

import { createMaterialWithdrawal, getCollectionPointMaterials } from "./materials.controller";
import { createMaterialWithdrawalSchema } from "./materials.validators";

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
 *         description: >
 *           { categories: [{ code, description, isAccepting, capacityKg, stockKg,
 *           occupancyPercent, level }], totals: { capacityKg, stockKg, occupancyPercent,
 *           criticalCount } }. Stock = CONFIRMED disposals - withdrawals. Only APPROVED links of
 *           active categories. level: OK (< 85%), CRITICAL (>= 85%), FULL (>= 100%), null without a
 *           limit. totals.occupancyPercent compares only the categories that have a limit.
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
 *                 maximum: 100000
 *                 description: At most 3 decimal places
 *               notes:
 *                 type: string
 *                 maxLength: 500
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
  validate(createMaterialWithdrawalSchema),
  createMaterialWithdrawal,
);
