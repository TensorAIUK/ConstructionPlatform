import { and, eq } from "drizzle-orm";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "@cp/db";

export type PermissionAction = "view" | "create" | "edit" | "approve" | "delete";

export class ForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ForbiddenError";
  }
}

export interface PermissionDecision {
  allowed: boolean;
  scopeConstraint: string | null;
  hiddenFields: string[];
}

export async function checkPermission(
  db: PgliteDatabase<typeof schema>,
  roleId: string,
  moduleName: string,
  resourceName: string,
  action: PermissionAction
): Promise<PermissionDecision> {
  const rows = await db
    .select()
    .from(schema.modulePermissions)
    .where(
      and(
        eq(schema.modulePermissions.roleId, roleId),
        eq(schema.modulePermissions.moduleName, moduleName),
        eq(schema.modulePermissions.resourceName, resourceName),
        eq(schema.modulePermissions.approvalStatus, "Approved")
      )
    );

  const perm = rows[0];
  if (!perm || perm.scopeConstraint === "DENY_ALL") {
    return { allowed: false, scopeConstraint: "DENY_ALL", hiddenFields: [] };
  }

  const actionMap: Record<PermissionAction, boolean> = {
    view: perm.canView,
    create: perm.canCreate,
    edit: perm.canEdit,
    approve: perm.canApprove,
    delete: perm.canDelete,
  };

  const hiddenFields = perm.hiddenFields
    ? perm.hiddenFields.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  return {
    allowed: actionMap[action],
    scopeConstraint: perm.scopeConstraint ?? null,
    hiddenFields,
  };
}

export async function assertProjectPermission(
  db: PgliteDatabase<typeof schema>,
  projectId: string,
  userId: string,
  moduleName: string,
  resourceName: string,
  action: PermissionAction
): Promise<PermissionDecision> {
  const memberships = await db
    .select()
    .from(schema.projectMemberships)
    .where(
      and(
        eq(schema.projectMemberships.projectId, projectId),
        eq(schema.projectMemberships.userId, userId)
      )
    );

  const membership = memberships[0];
  if (!membership) {
    throw new ForbiddenError(`User ${userId} is not a member of project ${projectId}`);
  }

  const decision = await checkPermission(
    db,
    membership.roleId,
    moduleName,
    resourceName,
    action
  );

  if (!decision.allowed) {
    throw new ForbiddenError(
      `Role ${membership.roleId} is not permitted to ${action} ${moduleName}.${resourceName}`
    );
  }

  return decision;
}

export function redactFields<T extends Record<string, unknown>>(
  record: T,
  hiddenFields: string[]
): Partial<T> {
  if (hiddenFields.length === 0) return record;
  const hiddenSet = new Set(hiddenFields);
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(record)) {
    if (!hiddenSet.has(k)) {
      (out as Record<string, unknown>)[k] = v;
    }
  }
  return out;
}
