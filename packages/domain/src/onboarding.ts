import crypto from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "@cp/db";

export interface OnboardingInput {
  projectId: string;
  ownerUserId: string;
  title: string;
  categoryIds: string[];
  propertyTypeId?: string;
  startingStageId?: string;
  originalBudgetPence?: number;
  contingencyPence?: number;
}

export interface OnboardingResult {
  projectId: string;
  stagesCreated: { stageId: string; stageName: string; stageOrder: number }[];
  deduplicatedCount: number;
}

export async function createProjectFromOnboarding(
  db: PgliteDatabase<typeof schema>,
  input: OnboardingInput
): Promise<OnboardingResult> {
  if (input.categoryIds.length === 0) {
    throw new Error("At least one project category must be selected.");
  }

  // Only Approved categories may be used in live customer project generation
  const approvedCats = await db
    .select()
    .from(schema.mainCategories)
    .where(
      and(
        inArray(schema.mainCategories.categoryId, input.categoryIds),
        eq(schema.mainCategories.approvalStatus, "Approved")
      )
    );

  if (approvedCats.length !== input.categoryIds.length) {
    const found = new Set(approvedCats.map((c) => c.categoryId));
    const missingOrDraft = input.categoryIds.filter((id) => !found.has(id));
    throw new Error(
      `Categories not approved for live onboarding: ${missingOrDraft.join(", ")}`
    );
  }

  // Fetch approved category-to-stage mappings and join with approved master stages
  const mappings = await db
    .select({
      stageId: schema.masterStages.stageId,
      stageName: schema.masterStages.stageName,
      defaultOrder: schema.masterStages.defaultOrder,
    })
    .from(schema.categoryStageMap)
    .innerJoin(
      schema.masterStages,
      eq(schema.categoryStageMap.stageId, schema.masterStages.stageId)
    )
    .where(
      and(
        inArray(schema.categoryStageMap.categoryId, input.categoryIds),
        eq(schema.categoryStageMap.approvalStatus, "Approved"),
        eq(schema.masterStages.approvalStatus, "Approved")
      )
    );

  // Deterministic deduplication by stageId
  const uniqueStages = new Map<string, { stageId: string; stageName: string; defaultOrder: number }>();
  for (const m of mappings) {
    if (!uniqueStages.has(m.stageId)) {
      uniqueStages.set(m.stageId, m);
    }
  }
  const deduplicatedCount = mappings.length - uniqueStages.size;
  const sortedStages = Array.from(uniqueStages.values()).sort(
    (a, b) => a.defaultOrder - b.defaultOrder
  );

  await db.insert(schema.projects).values({
    projectId: input.projectId,
    title: input.title,
    propertyTypeId: input.propertyTypeId ?? null,
    startingStageId: input.startingStageId ?? null,
    originalBudgetPence: input.originalBudgetPence ?? 0,
    contingencyPence: input.contingencyPence ?? 0,
  });

  await db.insert(schema.projectMemberships).values({
    projectId: input.projectId,
    userId: input.ownerUserId,
    roleId: "ROLE_HOME_OWNER",
  });

  for (const catId of input.categoryIds) {
    await db.insert(schema.projectCategories).values({
      projectId: input.projectId,
      categoryId: catId,
    });
  }

  const stagesCreated: { stageId: string; stageName: string; stageOrder: number }[] = [];
  for (let idx = 0; idx < sortedStages.length; idx++) {
    const st = sortedStages[idx]!;
    const order = idx + 1;
    await db.insert(schema.projectStages).values({
      projectStageId: `${input.projectId}_${st.stageId}`,
      projectId: input.projectId,
      sourceStageId: st.stageId,
      stageName: st.stageName,
      stageOrder: order,
      status: "planned",
    });
    stagesCreated.push({ stageId: st.stageId, stageName: st.stageName, stageOrder: order });
  }

  await db.insert(schema.auditLogs).values({
    auditId: crypto.randomUUID(),
    projectId: input.projectId,
    actorUserId: input.ownerUserId,
    action: "PROJECT_CREATED_FROM_ONBOARDING",
    entityType: "project",
    entityId: input.projectId,
    payload: { categoryIds: input.categoryIds, stagesCount: stagesCreated.length },
  });

  return { projectId: input.projectId, stagesCreated, deduplicatedCount };
}
