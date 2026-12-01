import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";

const ApprovalStatus = z.enum(["Draft", "In Review", "Approved", "Retired"]);
const BoolStr = z
  .string()
  .transform((v) => v.trim().toUpperCase())
  .pipe(z.enum(["TRUE", "FALSE"]))
  .transform((v) => v === "TRUE");
const IntStr = z.coerce.number().int();

function readCsv(filePath: string): Record<string, string>[] {
  const raw = fs.readFileSync(filePath, "utf-8");
  const records = parse(raw, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];
  // Skip Row 2 schema hint row if someone exported directly from Excel with [REQUIRED]/[OPTIONAL]
  return records.filter((r) => {
    const firstVal = Object.values(r)[0] ?? "";
    return !firstVal.startsWith("[REQUIRED]") && !firstVal.startsWith("[OPTIONAL]");
  });
}

export interface ImportReport {
  importedCounts: Record<string, number>;
  approvedCounts: Record<string, number>;
  draftCounts: Record<string, number>;
  errors: string[];
}

export async function importFounderPackages(
  db: PgliteDatabase<typeof schema>,
  templatesRoot: string
): Promise<ImportReport> {
  const report: ImportReport = {
    importedCounts: {},
    approvedCounts: {},
    draftCounts: {},
    errors: [],
  };

  const track = (table: string, status: string) => {
    report.importedCounts[table] = (report.importedCounts[table] ?? 0) + 1;
    if (status === "Approved") {
      report.approvedCounts[table] = (report.approvedCounts[table] ?? 0) + 1;
    } else {
      report.draftCounts[table] = (report.draftCounts[table] ?? 0) + 1;
    }
  };

  // --- WP01 ---
  const wp01Dir = path.join(templatesRoot, "wp01", "csv");
  const mainCatSchema = z.object({
    category_id: z.string().min(1),
    category_name: z.string().min(1),
    description: z.string().optional().default(""),
    display_order: IntStr,
    is_active: BoolStr,
    version: z.string().min(1),
    approval_status: ApprovalStatus,
    approved_by: z.string().optional().default(""),
    approved_date: z.string().optional().default(""),
  });

  for (const row of readCsv(path.join(wp01Dir, "01_Main_Categories.csv"))) {
    const parsed = mainCatSchema.parse(row);
    await db
      .insert(schema.mainCategories)
      .values({
        categoryId: parsed.category_id,
        categoryName: parsed.category_name,
        description: parsed.description || null,
        displayOrder: parsed.display_order,
        isActive: parsed.is_active,
        version: parsed.version,
        approvalStatus: parsed.approval_status,
        approvedBy: parsed.approved_by || null,
        approvedDate: parsed.approved_date || null,
      })
      .onConflictDoUpdate({
        target: schema.mainCategories.categoryId,
        set: {
          categoryName: parsed.category_name,
          approvalStatus: parsed.approval_status,
          version: parsed.version,
        },
      });
    track("main_categories", parsed.approval_status);
  }

  const stageSchema = z.object({
    stage_id: z.string().min(1),
    stage_code: z.string().min(1),
    stage_name: z.string().min(1),
    description: z.string().optional().default(""),
    default_order: IntStr,
    version: z.string().min(1),
    approval_status: ApprovalStatus,
  });

  for (const row of readCsv(path.join(wp01Dir, "03_Master_Stages.csv"))) {
    const parsed = stageSchema.parse(row);
    await db
      .insert(schema.masterStages)
      .values({
        stageId: parsed.stage_id,
        stageCode: parsed.stage_code,
        stageName: parsed.stage_name,
        description: parsed.description || null,
        defaultOrder: parsed.default_order,
        version: parsed.version,
        approvalStatus: parsed.approval_status,
      })
      .onConflictDoUpdate({
        target: schema.masterStages.stageId,
        set: { stageName: parsed.stage_name, approvalStatus: parsed.approval_status },
      });
    track("master_stages", parsed.approval_status);
  }

  const catStageSchema = z.object({
    map_id: z.string().min(1),
    category_id: z.string().min(1),
    stage_id: z.string().min(1),
    stage_order: IntStr,
    is_mandatory: BoolStr,
    notes: z.string().optional().default(""),
    approval_status: ApprovalStatus,
  });

  for (const row of readCsv(path.join(wp01Dir, "04_Category_Stage_Map.csv"))) {
    const parsed = catStageSchema.parse(row);
    await db
      .insert(schema.categoryStageMap)
      .values({
        mapId: parsed.map_id,
        categoryId: parsed.category_id,
        stageId: parsed.stage_id,
        stageOrder: parsed.stage_order,
        isMandatory: parsed.is_mandatory,
        notes: parsed.notes || null,
        approvalStatus: parsed.approval_status,
      })
      .onConflictDoUpdate({
        target: schema.categoryStageMap.mapId,
        set: { stageOrder: parsed.stage_order, approvalStatus: parsed.approval_status },
      });
    track("category_stage_map", parsed.approval_status);
  }

  const propTypeSchema = z.object({
    property_type_id: z.string().min(1),
    property_type_name: z.string().min(1),
    typical_constraints: z.string().optional().default(""),
    display_order: IntStr,
    approval_status: ApprovalStatus,
  });

  for (const row of readCsv(path.join(wp01Dir, "05_Property_Types.csv"))) {
    const parsed = propTypeSchema.parse(row);
    await db
      .insert(schema.propertyTypes)
      .values({
        propertyTypeId: parsed.property_type_id,
        propertyTypeName: parsed.property_type_name,
        typicalConstraints: parsed.typical_constraints || null,
        displayOrder: parsed.display_order,
        approvalStatus: parsed.approval_status,
      })
      .onConflictDoNothing();
    track("property_types", parsed.approval_status);
  }

  const startStageSchema = z.object({
    starting_stage_id: z.string().min(1),
    starting_stage_name: z.string().min(1),
    maps_to_stage_id: z.string().min(1),
    display_order: IntStr,
    approval_status: ApprovalStatus,
  });

  for (const row of readCsv(path.join(wp01Dir, "06_Starting_Stages.csv"))) {
    const parsed = startStageSchema.parse(row);
    await db
      .insert(schema.startingStages)
      .values({
        startingStageId: parsed.starting_stage_id,
        startingStageName: parsed.starting_stage_name,
        mapsToStageId: parsed.maps_to_stage_id,
        displayOrder: parsed.display_order,
        approvalStatus: parsed.approval_status,
      })
      .onConflictDoNothing();
    track("starting_stages", parsed.approval_status);
  }

  // --- WP02 ---
  const wp02Dir = path.join(templatesRoot, "wp02", "csv");
  const qnSchema = z.object({
    questionnaire_id: z.string().min(1),
    title: z.string().min(1),
    scope: z.string().min(1),
    applies_to_category_id: z.string().optional().default(""),
    version: z.string().min(1),
    approval_status: ApprovalStatus,
  });

  for (const row of readCsv(path.join(wp02Dir, "01_Questionnaires.csv"))) {
    const parsed = qnSchema.parse(row);
    await db
      .insert(schema.questionnaires)
      .values({
        questionnaireId: parsed.questionnaire_id,
        title: parsed.title,
        scope: parsed.scope,
        appliesToCategoryId: parsed.applies_to_category_id || null,
        version: parsed.version,
        approvalStatus: parsed.approval_status,
      })
      .onConflictDoNothing();
    track("questionnaires", parsed.approval_status);
  }

  const qSchema = z.object({
    question_id: z.string().min(1),
    questionnaire_id: z.string().min(1),
    section_name: z.string().min(1),
    display_order: IntStr,
    question_text: z.string().min(1),
    help_text: z.string().optional().default(""),
    answer_type: z.string().min(1),
    is_required: BoolStr,
    allow_unsure: BoolStr,
    unsure_companion_guidance: z.string().optional().default(""),
    version: z.string().min(1),
    approval_status: ApprovalStatus,
  });

  for (const row of readCsv(path.join(wp02Dir, "02_Questions.csv"))) {
    const parsed = qSchema.parse(row);
    await db
      .insert(schema.questions)
      .values({
        questionId: parsed.question_id,
        questionnaireId: parsed.questionnaire_id,
        sectionName: parsed.section_name,
        displayOrder: parsed.display_order,
        questionText: parsed.question_text,
        helpText: parsed.help_text || null,
        answerType: parsed.answer_type,
        isRequired: parsed.is_required,
        allowUnsure: parsed.allow_unsure,
        unsureCompanionGuidance: parsed.unsure_companion_guidance || null,
        version: parsed.version,
        approvalStatus: parsed.approval_status,
      })
      .onConflictDoNothing();
    track("questions", parsed.approval_status);
  }

  // --- WP13 ---
  const wp13Dir = path.join(templatesRoot, "wp13", "csv");
  const roleSchema = z.object({
    role_id: z.string().min(1),
    role_name: z.string().min(1),
    role_scope: z.string().min(1),
    description: z.string().min(1),
    approval_status: ApprovalStatus,
  });

  for (const row of readCsv(path.join(wp13Dir, "01_Project_Roles.csv"))) {
    const parsed = roleSchema.parse(row);
    await db
      .insert(schema.projectRoles)
      .values({
        roleId: parsed.role_id,
        roleName: parsed.role_name,
        roleScope: parsed.role_scope,
        description: parsed.description,
        approvalStatus: parsed.approval_status,
      })
      .onConflictDoNothing();
    track("project_roles", parsed.approval_status);
  }

  const permSchema = z.object({
    perm_id: z.string().min(1),
    role_id: z.string().min(1),
    module_name: z.string().min(1),
    resource_name: z.string().min(1),
    can_view: BoolStr,
    can_create: BoolStr,
    can_edit: BoolStr,
    can_approve: BoolStr,
    can_delete: BoolStr,
    scope_constraint: z.string().optional().default(""),
    hidden_fields: z.string().optional().default(""),
    approval_status: ApprovalStatus,
  });

  for (const row of readCsv(path.join(wp13Dir, "02_Module_Permissions.csv"))) {
    const parsed = permSchema.parse(row);
    await db
      .insert(schema.modulePermissions)
      .values({
        permId: parsed.perm_id,
        roleId: parsed.role_id,
        moduleName: parsed.module_name,
        resourceName: parsed.resource_name,
        canView: parsed.can_view,
        canCreate: parsed.can_create,
        canEdit: parsed.can_edit,
        canApprove: parsed.can_approve,
        canDelete: parsed.can_delete,
        scopeConstraint: parsed.scope_constraint || null,
        hiddenFields: parsed.hidden_fields || null,
        approvalStatus: parsed.approval_status,
      })
      .onConflictDoNothing();
    track("module_permissions", parsed.approval_status);
  }

  return report;
}
