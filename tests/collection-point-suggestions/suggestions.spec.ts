jest.mock("../../src/config/firebase", () => jest.requireActual("../support/firebase-mock"));
jest.mock("../../src/config/prisma", () => jest.requireActual("../support/prisma-mock"));

import request from "supertest";
import { app } from "../../src/app";
import {
  CollectionPointSuggestionStatus,
  CollectionPointSuggestionTopic,
  Role,
  type CollectionPointSuggestionStatus as SuggestionStatus,
} from "../../src/generated/prisma/enums";
import { bearer, installIdentities } from "../support/identities";
import { prisma, resetPrismaMock } from "../support/prisma-mock";

const POINT_ID = "11111111-1111-4111-8111-111111111111";
const SUGGESTION_ID = "22222222-2222-4222-8222-222222222222";
const flushAudit = () => new Promise((resolve) => setImmediate(resolve));

const suggestionRow = (status: SuggestionStatus = CollectionPointSuggestionStatus.OPEN) => ({
  id: SUGGESTION_ID,
  collectionPointId: POINT_ID,
  topic: CollectionPointSuggestionTopic.ADDRESS,
  message: "O endereço precisa de correção.",
  status,
  createdAt: new Date("2026-12-05T12:00:00.000Z"),
  updatedAt: new Date("2026-12-05T12:00:00.000Z"),
  resolvedAt:
    status === CollectionPointSuggestionStatus.RESOLVED
      ? new Date("2026-12-05T13:00:00.000Z")
      : null,
  submittedBy: { id: "user-citizen", name: "Pessoa Cidadã" },
  resolvedBy:
    status === CollectionPointSuggestionStatus.RESOLVED
      ? { id: "user-admin", name: "Pessoa Admin" }
      : null,
  collectionPoint: { id: POINT_ID, name: "EcoPonto Centro" },
});

beforeEach(() => {
  resetPrismaMock();
  installIdentities();
});

describe("POST /collection-points/:id/suggestions", () => {
  it("requires authentication and limits the route to citizens and collectors", async () => {
    const noLogin = await request(app)
      .post(`/collection-points/${POINT_ID}/suggestions`)
      .send({ topic: "ADDRESS", message: "Atualizar o endereço." });
    const admin = await request(app)
      .post(`/collection-points/${POINT_ID}/suggestions`)
      .set(bearer(Role.ADMIN))
      .send({ topic: "ADDRESS", message: "Atualizar o endereço." });

    expect(noLogin.status).toBe(401);
    expect(admin.status).toBe(403);
  });

  it("stores the authenticated user's suggestion and rejects invalid/unknown input", async () => {
    prisma.collectionPoint.findUnique.mockResolvedValue({ id: POINT_ID });
    prisma.collectionPointSuggestion.create.mockResolvedValue(suggestionRow());

    const created = await request(app)
      .post(`/collection-points/${POINT_ID}/suggestions`)
      .set(bearer(Role.CITIZEN))
      .send({ topic: "ADDRESS", message: " O endereço precisa de correção. " });

    expect(created.status).toBe(201);
    expect(created.body.status).toBe("OPEN");
    expect(prisma.collectionPointSuggestion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          submittedById: "user-citizen",
          collectionPointId: POINT_ID,
          topic: "ADDRESS",
          message: "O endereço precisa de correção.",
        }),
      }),
    );

    const invalid = await request(app)
      .post(`/collection-points/${POINT_ID}/suggestions`)
      .set(bearer(Role.CITIZEN))
      .send({ topic: "BAD_TOPIC", message: "Mensagem" });
    expect(invalid.status).toBe(400);

    prisma.collectionPoint.findUnique.mockResolvedValue(null);
    const missingPoint = await request(app)
      .post(`/collection-points/${POINT_ID}/suggestions`)
      .set(bearer(Role.CITIZEN))
      .send({ topic: "ADDRESS", message: "Mensagem válida." });
    expect(missingPoint.status).toBe(404);
    await flushAudit();
  });

  it("rejects messages over 1000 characters", async () => {
    const response = await request(app)
      .post(`/collection-points/${POINT_ID}/suggestions`)
      .set(bearer(Role.CITIZEN))
      .send({ topic: "OTHER", message: "x".repeat(1001) });

    expect(response.status).toBe(400);
  });
});

describe("GET /admin/suggestions and PATCH /admin/suggestions/:id/resolve", () => {
  it("lists suggestions for admins with pagination and status filter", async () => {
    prisma.collectionPointSuggestion.findMany.mockResolvedValue([suggestionRow()]);
    prisma.collectionPointSuggestion.count.mockResolvedValue(1);

    const response = await request(app)
      .get("/admin/suggestions?status=OPEN&limit=10&offset=5")
      .set(bearer(Role.ADMIN));

    expect(response.status).toBe(200);
    expect(response.headers["x-total-count"]).toBe("1");
    expect(response.body[0].collectionPoint.name).toBe("EcoPonto Centro");
    expect(prisma.collectionPointSuggestion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: "OPEN" }, take: 10, skip: 5 }),
    );
  });

  it("does not allow non-admins and marks a suggestion resolved idempotently", async () => {
    const forbidden = await request(app).get("/admin/suggestions").set(bearer(Role.CITIZEN));
    expect(forbidden.status).toBe(403);

    prisma.collectionPointSuggestion.findUnique.mockResolvedValue(suggestionRow());
    prisma.collectionPointSuggestion.update.mockResolvedValue(
      suggestionRow(CollectionPointSuggestionStatus.RESOLVED),
    );
    const resolved = await request(app)
      .patch(`/admin/suggestions/${SUGGESTION_ID}/resolve`)
      .set(bearer(Role.ADMIN));

    expect(resolved.status).toBe(200);
    expect(resolved.body.status).toBe("RESOLVED");
    expect(prisma.collectionPointSuggestion.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: SUGGESTION_ID },
        data: expect.objectContaining({ status: "RESOLVED", resolvedById: "user-admin" }),
      }),
    );
    await flushAudit();
  });
});
