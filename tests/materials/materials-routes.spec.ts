jest.mock("../../src/config/firebase", () => jest.requireActual("../support/firebase-mock"));
jest.mock("../../src/config/prisma", () => jest.requireActual("../support/prisma-mock"));

import request from "supertest";
import { app } from "../../src/app";
import { Role } from "../../src/generated/prisma/enums";
import { bearer, installIdentities, users } from "../support/identities";
import { prisma, resetPrismaMock } from "../support/prisma-mock";

const POINT_ID = "point-1";
const PLASTIC = "category-plastic";
const PAPER = "category-paper";
const COLLECTOR_ID = users[Role.COLLECTOR].id;

const decimal = (value: number) => ({ toString: () => String(value) });

const link = (categoryId: string, name: string, capacityKg: number | null) => ({
  categoryId,
  capacityKg: capacityKg === null ? null : decimal(capacityKg),
  isAccepting: true,
  category: { id: categoryId, name, description: null },
});

function givenPoint(collectorId = COLLECTOR_ID) {
  prisma.collectionPoint.findUnique.mockResolvedValue({
    collectorId,
    categories: [link(PLASTIC, "PLASTIC", 100), link(PAPER, "PAPER", null)],
  });
  prisma.disposalRecord.groupBy.mockResolvedValue([
    { categoryId: PLASTIC, _sum: { weightKg: decimal(60) } },
    { categoryId: PAPER, _sum: { weightKg: decimal(500) } },
  ]);
  prisma.materialWithdrawal.groupBy.mockResolvedValue([
    { categoryId: PLASTIC, _sum: { weightKg: decimal(10) } },
  ]);
}

beforeEach(() => {
  resetPrismaMock();
  installIdentities();
});

describe("GET /collection-points/:id/materials (BE-20)", () => {
  it("returns stock per category and an occupancy that ignores unlimited categories", async () => {
    givenPoint();

    const response = await request(app)
      .get(`/collection-points/${POINT_ID}/materials`)
      .set(bearer(Role.COLLECTOR));

    expect(response.status).toBe(200);
    expect(response.body.categories).toEqual([
      expect.objectContaining({ code: "PLASTIC", stockKg: 50, occupancyPercent: 50, level: "OK" }),
      expect.objectContaining({ code: "PAPER", stockKg: 500, occupancyPercent: null, level: null }),
    ]);
    // 500 kg of PAPER (no limit) must not count against the 100 kg limit of PLASTIC.
    expect(response.body.totals).toEqual({
      capacityKg: 100,
      stockKg: 550,
      occupancyPercent: 50,
      criticalCount: 0,
    });
  });

  it("forbids another collector's point", async () => {
    givenPoint("another-collector");

    const response = await request(app)
      .get(`/collection-points/${POINT_ID}/materials`)
      .set(bearer(Role.COLLECTOR));

    expect(response.status).toBe(403);
  });

  it("lets an admin read any point", async () => {
    givenPoint("another-collector");

    const response = await request(app)
      .get(`/collection-points/${POINT_ID}/materials`)
      .set(bearer(Role.ADMIN));

    expect(response.status).toBe(200);
  });
});

describe("POST /collection-points/:id/materials/:categoryId/withdrawals (BE-20)", () => {
  const withdraw = (body: object) =>
    request(app)
      .post(`/collection-points/${POINT_ID}/materials/${PLASTIC}/withdrawals`)
      .set(bearer(Role.COLLECTOR))
      .send(body);

  it.each([
    ["zero weight", { weightKg: 0 }],
    ["more than three decimals", { weightKg: 1.2345 }],
    ["weight as a string", { weightKg: "10" }],
    ["unknown field", { weightKg: 1, collectorId: "x" }],
    ["notes longer than 500", { weightKg: 1, notes: "a".repeat(501) }],
  ])("answers 400 for %s before touching the database", async (_case, body) => {
    const response = await withdraw(body);

    expect(response.status).toBe(400);
    expect(prisma.collectionPoint.findUnique).not.toHaveBeenCalled();
  });

  it("registers a withdrawal within the stock, re-checked inside a locked transaction", async () => {
    givenPoint();
    prisma.$transaction.mockImplementation(async (work: (tx: unknown) => unknown) => work(prisma));
    prisma.$queryRaw.mockResolvedValue([{ pointId: POINT_ID }]);
    prisma.pointCategory.findFirst.mockResolvedValue({ categoryId: PLASTIC });
    prisma.disposalRecord.aggregate.mockResolvedValue({ _sum: { weightKg: decimal(60) } });
    prisma.materialWithdrawal.aggregate.mockResolvedValue({ _sum: { weightKg: decimal(10) } });
    prisma.materialWithdrawal.create.mockImplementation(async ({ data }: { data: object }) => ({
      id: "withdrawal-1",
      withdrawnAt: new Date(),
      ...data,
      weightKg: decimal((data as { weightKg: number }).weightKg),
      notes: (data as { notes?: string }).notes ?? null,
    }));

    const response = await withdraw({ weightKg: 20.5, notes: "  Coleta da cooperativa  " });

    expect(response.status).toBe(201);
    expect(prisma.materialWithdrawal.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        weightKg: 20.5,
        notes: "Coleta da cooperativa",
        registeredById: COLLECTOR_ID,
      }),
    });
  });

  it("answers 422 when the withdrawal is above the stock", async () => {
    givenPoint();

    const response = await withdraw({ weightKg: 51 });

    expect(response.status).toBe(422);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe("a full category stops receiving disposals (BE-20)", () => {
  function givenFullCategory() {
    prisma.collectionPoint.findUnique.mockResolvedValue({
      id: POINT_ID,
      collectorId: COLLECTOR_ID,
      status: "APPROVED",
    });
    prisma.wasteCategory.findFirst.mockResolvedValue({ id: PLASTIC, name: "PLASTIC" });
    prisma.pointCategory.findFirst.mockResolvedValue({
      isAccepting: true,
      capacityKg: decimal(100),
    });
    prisma.disposalRecord.aggregate.mockResolvedValue({ _sum: { weightKg: decimal(120) } });
    prisma.materialWithdrawal.aggregate.mockResolvedValue({ _sum: { weightKg: decimal(20) } });
  }

  const body = { collectionPointId: POINT_ID, categoryId: PLASTIC, weightKg: 1 };

  it("for a citizen's log", async () => {
    givenFullCategory();

    const response = await request(app).post("/disposals").set(bearer(Role.CITIZEN)).send(body);

    expect(response.status).toBe(422);
    expect(prisma.disposalRecord.create).not.toHaveBeenCalled();
  });

  it("for a collector's counter receipt (INT-10)", async () => {
    givenFullCategory();

    const response = await request(app)
      .post("/disposals/received")
      .set(bearer(Role.COLLECTOR))
      .send(body);

    expect(response.status).toBe(422);
    expect(prisma.disposalRecord.create).not.toHaveBeenCalled();
  });
});
