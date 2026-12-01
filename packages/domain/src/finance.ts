import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "@cp/db";
import { assertProjectPermission } from "./rbac";

export interface FinancialSummary {
  originalBudgetPence: number;
  contingencyPence: number;
  committedPence: number;
  approvedVariationsPence: number;
  pendingVariationsPence: number;
  paidPence: number;
  outstandingCommittedPence: number;
  forecastFinalPence: number;
}

export async function getFinancialSummary(
  db: PgliteDatabase<typeof schema>,
  projectId: string,
  actorUserId: string
): Promise<FinancialSummary> {
  await assertProjectPermission(db, projectId, actorUserId, "Finance", "project_budget", "view");

  const projectRows = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.projectId, projectId));
  const project = projectRows[0];
  if (!project) throw new Error(`Project ${projectId} not found`);

  const projectVars = await db
    .select()
    .from(schema.variations)
    .where(eq(schema.variations.projectId, projectId));

  let approvedVariationsPence = 0;
  let pendingVariationsPence = 0;
  for (const v of projectVars) {
    if (v.status === "Approved" || v.status === "Implemented") {
      approvedVariationsPence += v.amountPence;
    } else if (v.status === "Submitted" || v.status === "Under Review") {
      pendingVariationsPence += v.amountPence;
    }
  }

  const committedPence = project.committedPence;
  const paidPence = project.paidPence;
  const outstandingCommittedPence = Math.max(0, committedPence - paidPence);
  const forecastFinalPence = Math.max(
    project.originalBudgetPence + approvedVariationsPence,
    committedPence + project.contingencyPence
  );

  return {
    originalBudgetPence: project.originalBudgetPence,
    contingencyPence: project.contingencyPence,
    committedPence,
    approvedVariationsPence,
    pendingVariationsPence,
    paidPence,
    outstandingCommittedPence,
    forecastFinalPence,
  };
}

export async function approveVariation(
  db: PgliteDatabase<typeof schema>,
  projectId: string,
  variationId: string,
  approverUserId: string
): Promise<{ variationId: string; newCommittedPence: number }> {
  await assertProjectPermission(db, projectId, approverUserId, "Variations", "variation_record", "approve");

  const varRows = await db
    .select()
    .from(schema.variations)
    .where(
      and(
        eq(schema.variations.variationId, variationId),
        eq(schema.variations.projectId, projectId)
      )
    );
  const variation = varRows[0];
  if (!variation) throw new Error(`Variation ${variationId} not found`);
  if (variation.status === "Approved" || variation.status === "Implemented") {
    throw new Error(`Variation ${variationId} is already approved`);
  }

  const projRows = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.projectId, projectId));
  const project = projRows[0]!;
  const newCommittedPence = project.committedPence + variation.amountPence;

  await db
    .update(schema.variations)
    .set({ status: "Approved", approvedByUserId: approverUserId })
    .where(eq(schema.variations.variationId, variationId));

  await db
    .update(schema.projects)
    .set({ committedPence: newCommittedPence })
    .where(eq(schema.projects.projectId, projectId));

  await db.insert(schema.auditLogs).values({
    auditId: crypto.randomUUID(),
    projectId,
    actorUserId: approverUserId,
    action: "VARIATION_APPROVED",
    entityType: "variation",
    entityId: variationId,
    payload: {
      amountPence: variation.amountPence,
      previousCommittedPence: project.committedPence,
      newCommittedPence,
    },
  });

  return { variationId, newCommittedPence };
}
