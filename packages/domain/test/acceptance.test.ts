import path from "node:path";
import { describe, it, expect, beforeAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import * as schema from "@cp/db";
import { INIT_SQL, importFounderPackages } from "@cp/db";
import {
  createProjectFromOnboarding,
  getFinancialSummary,
  approveVariation,
  assertProjectPermission,
  ForbiddenError,
  scheduleActivities,
  calculateDelayImpact,
  CircularDependencyError,
} from "../src";

describe("Construction Platform Acceptance Scenarios (Section 41.1)", () => {
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeAll(async () => {
    const client = new PGlite();
    await client.exec(INIT_SQL);
    db = drizzle(client, { schema });
    const templatesRoot = path.resolve(__dirname, "../../../templates");
    const report = await importFounderPackages(db, templatesRoot);

    expect(report.importedCounts["main_categories"]).toBe(13);
    expect(report.approvedCounts["main_categories"]).toBe(3); // CAT_EXT, CAT_KIT, CAT_BATH
    expect(report.draftCounts["main_categories"]).toBe(10);

    await db.insert(schema.users).values([
      { userId: "user_homeowner", email: "alice@example.co.uk", fullName: "Alice Homeowner" },
      { userId: "user_contractor", email: "bob@builder.co.uk", fullName: "Bob Builder" },
    ]);
  });

  it("rejects Draft categories from live customer onboarding", async () => {
    await expect(
      createProjectFromOnboarding(db, {
        projectId: "proj_draft_fail",
        ownerUserId: "user_homeowner",
        title: "Loft Test",
        categoryIds: ["CAT_LOFT"],
      })
    ).rejects.toThrow(/not approved/i);
  });

  it("creates one coordinated project for Extension + Kitchen without duplicate stages", async () => {
    const res = await createProjectFromOnboarding(db, {
      projectId: "proj_ext_kit",
      ownerUserId: "user_homeowner",
      title: "Rear Extension & Kitchen",
      categoryIds: ["CAT_EXT", "CAT_KIT"],
      propertyTypeId: "PROP_SEMI",
      startingStageId: "START_IDEA",
      originalBudgetPence: 85_000_00,
      contingencyPence: 8_500_00,
    });

    // CAT_EXT has S01, S05, S06; CAT_KIT has S04, S07, S09 -> 6 unique stages
    const stageIds = res.stagesCreated.map((s) => s.stageId);
    expect(new Set(stageIds).size).toBe(stageIds.length);
    expect(stageIds).toEqual([
      "STG_01_BRIEF",
      "STG_04_PRECON",
      "STG_05_GROUND",
      "STG_06_SUPER",
      "STG_07_1STFIX",
      "STG_09_2NDFIX",
    ]);
  });

  it("enforces server-side RBAC: denies contractor access to homeowner budget and org private costs", async () => {
    await db.insert(schema.projectMemberships).values({
      projectId: "proj_ext_kit",
      userId: "user_contractor",
      roleId: "ROLE_MAIN_CONT",
    });

    await expect(
      getFinancialSummary(db, "proj_ext_kit", "user_contractor")
    ).rejects.toThrow(ForbiddenError);

    await expect(
      assertProjectPermission(
        db,
        "proj_ext_kit",
        "user_homeowner",
        "Organisation",
        "org_private_costs",
        "view"
      )
    ).rejects.toThrow(ForbiddenError);
  });

  it("updates committed expenditure once on variation approval and records an audit log", async () => {
    await db.insert(schema.variations).values([
      {
        variationId: "var_01",
        projectId: "proj_ext_kit",
        referenceCode: "VAR-001",
        title: "Additional steel beam padstones",
        amountPence: 1_250_00,
        status: "Submitted",
        raisedByUserId: "user_contractor",
      },
      {
        variationId: "var_02",
        projectId: "proj_ext_kit",
        referenceCode: "VAR-002",
        title: "Upgraded bi-fold doors (pending)",
        amountPence: 3_000_00,
        status: "Submitted",
        raisedByUserId: "user_contractor",
      },
    ]);

    // Contractor cannot approve their own variation
    await expect(
      approveVariation(db, "proj_ext_kit", "var_01", "user_contractor")
    ).rejects.toThrow(ForbiddenError);

    // Homeowner approves VAR-001
    const approval = await approveVariation(db, "proj_ext_kit", "var_01", "user_homeowner");
    expect(approval.newCommittedPence).toBe(1_250_00);

    // Double approval is blocked
    await expect(
      approveVariation(db, "proj_ext_kit", "var_01", "user_homeowner")
    ).rejects.toThrow(/already approved/i);

    const summary = await getFinancialSummary(db, "proj_ext_kit", "user_homeowner");
    expect(summary.approvedVariationsPence).toBe(1_250_00);
    expect(summary.pendingVariationsPence).toBe(3_000_00);

    const logs = await db
      .select()
      .from(schema.auditLogs)
      .where(eq(schema.auditLogs.entityId, "var_01"));
    expect(logs).toHaveLength(1);
    expect(logs[0]?.action).toBe("VARIATION_APPROVED");
  });

  it("schedules construction DAG, detects circular dependencies, and calculates delay impact", () => {
    const activities = [
      { activityId: "A1", name: "Excavation", durationDays: 5 },
      { activityId: "A2", name: "Foundations", durationDays: 5 },
      { activityId: "A3", name: "Superstructure", durationDays: 10 },
      { activityId: "A4", name: "First Fix", durationDays: 5 },
    ];
    const deps = [
      { predecessorId: "A1", successorId: "A2", type: "FS" as const },
      { predecessorId: "A2", successorId: "A3", type: "FS" as const },
      { predecessorId: "A3", successorId: "A4", type: "FS" as const },
    ];

    const scheduled = scheduleActivities(activities, deps);
    expect(scheduled.find((s) => s.activityId === "A4")?.finishDay).toBe(25);

    const impacts = calculateDelayImpact(activities, deps, "A2", 4);
    expect(impacts.map((i) => i.activityId)).toEqual(["A2", "A3", "A4"]);
    expect(impacts.every((i) => i.slipDays === 4)).toBe(true);

    expect(() =>
      scheduleActivities(activities, [
        ...deps,
        { predecessorId: "A4", successorId: "A1", type: "FS" },
      ])
    ).toThrow(CircularDependencyError);
  });
});
