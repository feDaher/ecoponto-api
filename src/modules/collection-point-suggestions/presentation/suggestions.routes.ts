import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { authenticate } from "../../../middlewares/authenticate.middleware";
import { authorize } from "../../../middlewares/authorize.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { createSuggestion, listSuggestions, resolveSuggestion } from "./suggestions.controller";
import {
  createSuggestionSchema,
  listSuggestionsQuerySchema,
  suggestionIdParamsSchema,
  suggestionPointParamsSchema,
} from "./suggestions.validators";

export const suggestionsRoutes = Router();

/**
 * @openapi
 * components:
 *   schemas:
 *     CollectionPointSuggestion:
 *       type: object
 *       properties:
 *         id: { type: string, format: uuid }
 *         collectionPointId: { type: string, format: uuid }
 *         topic: { type: string, enum: [ADDRESS, HOURS, MATERIALS, CONTACT, OTHER] }
 *         message: { type: string, maxLength: 1000 }
 *         status: { type: string, enum: [OPEN, RESOLVED] }
 *         createdAt: { type: string, format: date-time }
 *         resolvedAt: { type: string, format: date-time, nullable: true }
 *         submittedBy: { type: object, nullable: true, properties: { id: { type: string }, name: { type: string } } }
 *         resolvedBy: { type: object, nullable: true, properties: { id: { type: string }, name: { type: string } } }
 *         collectionPoint: { type: object, properties: { id: { type: string }, name: { type: string } } }
 */

/**
 * @openapi
 * /collection-points/{id}/suggestions:
 *   post:
 *     summary: Suggest a correction to a collection point (Citizen or Collector)
 *     tags: [Collection Point Suggestions]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: false
 *             required: [topic, message]
 *             properties:
 *               topic: { type: string, enum: [ADDRESS, HOURS, MATERIALS, CONTACT, OTHER] }
 *               message: { type: string, minLength: 1, maxLength: 1000 }
 *     responses:
 *       201: { description: Suggestion submitted, content: { application/json: { schema: { $ref: '#/components/schemas/CollectionPointSuggestion' } } } }
 *       400: { description: Invalid point id or body }
 *       401: { description: Missing, invalid or expired token }
 *       403: { description: Only citizens and collectors may submit suggestions }
 *       404: { description: Collection point not found }
 */
suggestionsRoutes.post(
  "/collection-points/:id/suggestions",
  authenticate,
  authorize(Role.CITIZEN, Role.COLLECTOR),
  validate(suggestionPointParamsSchema, "params"),
  validate(createSuggestionSchema),
  createSuggestion,
);

/**
 * @openapi
 * /admin/suggestions:
 *   get:
 *     summary: List collection point suggestions for moderation (Administrator only)
 *     tags: [Collection Point Suggestions]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: status, schema: { type: string, enum: [OPEN, RESOLVED] } }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 100, default: 20 } }
 *       - { in: query, name: offset, schema: { type: integer, minimum: 0, maximum: 10000, default: 0 } }
 *     responses:
 *       200: { description: Suggestions ordered newest first }
 *       401: { description: Missing, invalid or expired token }
 *       403: { description: Administrator role required }
 *       400: { description: Invalid query parameters }
 */
suggestionsRoutes.get(
  "/admin/suggestions",
  authenticate,
  authorize(Role.ADMIN),
  validate(listSuggestionsQuerySchema, "query"),
  listSuggestions,
);

/**
 * @openapi
 * /admin/suggestions/{id}/resolve:
 *   patch:
 *     summary: Mark a collection point suggestion as resolved (Administrator only)
 *     tags: [Collection Point Suggestions]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200: { description: Suggestion marked as resolved, content: { application/json: { schema: { $ref: '#/components/schemas/CollectionPointSuggestion' } } } }
 *       400: { description: Invalid suggestion id }
 *       401: { description: Missing, invalid or expired token }
 *       403: { description: Administrator role required }
 *       404: { description: Suggestion not found }
 */
suggestionsRoutes.patch(
  "/admin/suggestions/:id/resolve",
  authenticate,
  authorize(Role.ADMIN),
  validate(suggestionIdParamsSchema, "params"),
  resolveSuggestion,
);
