jest.mock("../../src/config/firebase", () => jest.requireActual("../support/firebase-mock"));
jest.mock("../../src/config/prisma", () => jest.requireActual("../support/prisma-mock"));

import request from "supertest";
import { app } from "../../src/app";
import { Role } from "../../src/generated/prisma/enums";
import { bearer, installIdentities, users } from "../support/identities";
import { prisma, resetPrismaMock } from "../support/prisma-mock";

const POINT_ID = "point-1";
const CATEGORY_ID = "category-plastic";
const DISPOSAL_ID = "disposal-1";
const CITIZEN_ID = users[Role.CITIZEN].id;
const COLLECTOR_ID = users[Role.COLLECTOR].id;

const body = { collectionPointId: POINT_ID, categoryId: CATEGORY_ID, weightKg: 4 };

const row = (data: Record<string, unknown>) => ({
  id: DISPOSAL_ID,
  collectionId: null,
  pointsEarned: 0,
  status: "PENDING",
  createdAt: new Date(),
  updatedAt: new Date(),
  ...data,
  weightKg: { toString: () => String(data.weightKg) },
  collectionPoint: {
    id: POINT_ID,
    name: "Ecoponto Centro",
    city: "Manhuaçu",
    address: "Rua A, 1",
    collectorId: COLLECTOR_ID,
  },
  category: { id: CATEGORY_ID, name: "PLASTIC" },
});

function givenAcceptingPoint(collectorId = COLLECTOR_ID) {
  prisma.collectionPoint.findUnique.mockResolvedValue({
    id: POINT_ID,
    collectorId,
    status: "APPROVED",
  });
  prisma.wasteCategory.findFirst.mockResolvedValue({ id: CATEGORY_ID, name: "PLASTIC" });
  prisma.pointCategory.findFirst.mockResolvedValue({ isAccepting: true });
  prisma.disposalRecord.create.mockImplementation(async ({ data }: { data: object }) =>
    row(data as Record<string, unknown>),
  );
}

const asCollector = (payload: object) =>
  request(app).post("/disposals/received").set(bearer(Role.COLLECTOR)).send(payload);

beforeEach(() => {
  resetPrismaMock();
  installIdentities();
});

describe("POST /disposals/received (counter receipt, INT-10)", () => {
  it("logs an anonymous donor's delivery as PENDING with 0 points", async () => {
    givenAcceptingPoint();

    const response = await asCollector({
      ...body,
      donorName: "  José   da Silva ",
      destination: "RECYCLING",
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual(
      expect.objectContaining({
        citizenId: null,
        donorName: "José da Silva",
        destination: "RECYCLING",
        status: "PENDING",
        pointsEarned: 0,
      }),
    );
    expect(prisma.disposalRecord.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          citizenId: null,
          donorName: "José da Silva",
          destination: "RECYCLING",
          collectionPointId: POINT_ID,
          weightKg: 4,
        }),
      }),
    );
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });

  it("stores a blank donorName as null", async () => {
    givenAcceptingPoint();

    const response = await asCollector({ ...body, donorName: "   " });

    expect(response.status).toBe(201);
    expect(prisma.disposalRecord.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ donorName: null }) }),
    );
  });

  it("links the delivery to an active registered citizen", async () => {
    givenAcceptingPoint();
    prisma.user.findFirst.mockResolvedValue({ id: CITIZEN_ID });

    const response = await asCollector({ ...body, citizenId: CITIZEN_ID });

    expect(response.status).toBe(201);
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { id: CITIZEN_ID, role: "CITIZEN", isBlocked: false },
      select: { id: true },
    });
    expect(prisma.disposalRecord.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ citizenId: CITIZEN_ID, donorName: null }),
      }),
    );
  });

  it("answers 404 for an unknown, blocked or non-citizen account", async () => {
    givenAcceptingPoint();
    prisma.user.findFirst.mockResolvedValue(null);

    const response = await asCollector({ ...body, citizenId: "someone-else" });

    expect(response.status).toBe(404);
    expect(prisma.disposalRecord.create).not.toHaveBeenCalled();
  });

  it("rejects citizenId and donorName together", async () => {
    const response = await asCollector({ ...body, citizenId: CITIZEN_ID, donorName: "José" });

    expect(response.status).toBe(400);
    expect(prisma.disposalRecord.create).not.toHaveBeenCalled();
  });

  it("accepts only destinations from the catalog", async () => {
    const response = await asCollector({ ...body, destination: "landfill" });

    expect(response.status).toBe(400);
  });

  it("never takes the collector from the body", async () => {
    const response = await asCollector({ ...body, collectorId: "another-collector" });

    expect(response.status).toBe(400);
  });

  it("forbids registering at another collector's point", async () => {
    givenAcceptingPoint("another-collector");

    const response = await asCollector(body);

    expect(response.status).toBe(403);
    expect(prisma.wasteCategory.findFirst).not.toHaveBeenCalled();
    expect(prisma.disposalRecord.create).not.toHaveBeenCalled();
  });

  it("answers 404 for a point that is not approved", async () => {
    prisma.collectionPoint.findUnique.mockResolvedValue({
      id: POINT_ID,
      collectorId: COLLECTOR_ID,
      status: "PENDING",
    });

    const response = await asCollector(body);

    expect(response.status).toBe(404);
  });

  it("answers 422 when reception of the category is paused", async () => {
    givenAcceptingPoint();
    prisma.pointCategory.findFirst.mockResolvedValue({ isAccepting: false });

    const response = await asCollector(body);

    expect(response.status).toBe(422);
    expect(prisma.disposalRecord.create).not.toHaveBeenCalled();
  });

  it("applies the same date window as the citizen's log", async () => {
    const old = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString();

    givenAcceptingPoint();
    const response = await asCollector({ ...body, disposedAt: old });

    expect(response.status).toBe(400);
  });

  it.each([Role.CITIZEN, Role.ADMIN])("is not available to %s", async (role) => {
    const response = await request(app).post("/disposals/received").set(bearer(role)).send(body);

    expect(response.status).toBe(403);
  });
});

describe("GET /disposals/receipt-destinations", () => {
  it("returns the catalog codes accepted by the receipt", async () => {
    const response = await request(app)
      .get("/disposals/receipt-destinations")
      .set(bearer(Role.COLLECTOR));

    expect(response.status).toBe(200);
    expect(response.body.map((item: { id: string }) => item.id)).toEqual([
      "RECYCLING",
      "REUSE",
      "COMPOSTING",
      "ENERGY_RECOVERY",
      "OTHER",
    ]);
    // Not captured by GET /disposals/:id.
    expect(prisma.disposalRecord.findUnique).not.toHaveBeenCalled();
  });
});

describe("confirming a counter receipt", () => {
  const pending = (citizenId: string | null) =>
    row({
      citizenId,
      donorName: null,
      destination: null,
      collectionPointId: POINT_ID,
      categoryId: CATEGORY_ID,
      weightKg: 4,
      disposedAt: new Date(),
      citizen: citizenId ? { id: citizenId, name: "Maria da Silva" } : null,
    });

  it("confirms an anonymous donor's delivery with 0 points", async () => {
    prisma.disposalRecord.findUnique.mockResolvedValue(pending(null));
    prisma.disposalRecord.updateMany.mockResolvedValue({ count: 1 });

    const response = await request(app)
      .patch(`/disposals/${DISPOSAL_ID}/status`)
      .set(bearer(Role.COLLECTOR))
      .send({ status: "CONFIRMED" });

    expect(response.status).toBe(200);
    expect(prisma.disposalRecord.updateMany).toHaveBeenCalledWith({
      where: { id: DISPOSAL_ID, status: "PENDING" },
      data: { status: "CONFIRMED", pointsEarned: 0 },
    });
  });

  it("credits the registered citizen as usual (10 points per kg)", async () => {
    prisma.disposalRecord.findUnique.mockResolvedValue(pending(CITIZEN_ID));
    prisma.disposalRecord.updateMany.mockResolvedValue({ count: 1 });

    const response = await request(app)
      .patch(`/disposals/${DISPOSAL_ID}/status`)
      .set(bearer(Role.COLLECTOR))
      .send({ status: "CONFIRMED" });

    expect(response.status).toBe(200);
    expect(response.body.pointsEarned).toBe(40);
  });
});
