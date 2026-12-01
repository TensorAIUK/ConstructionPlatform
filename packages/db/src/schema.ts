import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  bigint,
  jsonb,
  primaryKey,
} from "drizzle-orm/pg-core";

// ============================================================================
// WP01: Master Classifications & Construction Stages
// ============================================================================

export const mainCategories = pgTable("main_categories", {
  categoryId: text("category_id").primaryKey(),
  categoryName: text("category_name").notNull(),
  description: text("description"),
  displayOrder: integer("display_order").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  version: text("version").notNull().default("1.0"),
  approvalStatus: text("approval_status").notNull().default("Draft"),
  approvedBy: text("approved_by"),
  approvedDate: text("approved_date"),
});

export const subcategories = pgTable("subcategories", {
  subcategoryId: text("subcategory_id").primaryKey(),
  categoryId: text("category_id")
    .notNull()
    .references(() => mainCategories.categoryId),
  subcategoryName: text("subcategory_name").notNull(),
  requiresPlanningCheck: boolean("requires_planning_check").notNull().default(false),
  requiresBuildingRegsCheck: boolean("requires_building_regs_check").notNull().default(false),
  displayOrder: integer("display_order").notNull(),
  version: text("version").notNull().default("1.0"),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

export const masterStages = pgTable("master_stages", {
  stageId: text("stage_id").primaryKey(),
  stageCode: text("stage_code").notNull(),
  stageName: text("stage_name").notNull(),
  description: text("description"),
  defaultOrder: integer("default_order").notNull(),
  version: text("version").notNull().default("1.0"),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

export const categoryStageMap = pgTable("category_stage_map", {
  mapId: text("map_id").primaryKey(),
  categoryId: text("category_id")
    .notNull()
    .references(() => mainCategories.categoryId),
  stageId: text("stage_id")
    .notNull()
    .references(() => masterStages.stageId),
  stageOrder: integer("stage_order").notNull(),
  isMandatory: boolean("is_mandatory").notNull().default(true),
  notes: text("notes"),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

export const propertyTypes = pgTable("property_types", {
  propertyTypeId: text("property_type_id").primaryKey(),
  propertyTypeName: text("property_type_name").notNull(),
  typicalConstraints: text("typical_constraints"),
  displayOrder: integer("display_order").notNull(),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

export const startingStages = pgTable("starting_stages", {
  startingStageId: text("starting_stage_id").primaryKey(),
  startingStageName: text("starting_stage_name").notNull(),
  mapsToStageId: text("maps_to_stage_id")
    .notNull()
    .references(() => masterStages.stageId),
  displayOrder: integer("display_order").notNull(),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

export const deliveryMethods = pgTable("delivery_methods", {
  deliveryMethodId: text("delivery_method_id").primaryKey(),
  deliveryMethodName: text("delivery_method_name").notNull(),
  description: text("description"),
  displayOrder: integer("display_order").notNull(),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

export const propertyOccupancy = pgTable("property_occupancy", {
  occupancyId: text("occupancy_id").primaryKey(),
  occupancyName: text("occupancy_name").notNull(),
  programmeImpactNote: text("programme_impact_note"),
  displayOrder: integer("display_order").notNull(),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

export const additionalClassifications = pgTable("additional_classifications", {
  classificationId: text("classification_id").primaryKey(),
  groupName: text("group_name").notNull(),
  classificationName: text("classification_name").notNull(),
  allowsMultiple: boolean("allows_multiple").notNull().default(true),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

export const applicabilityRules = pgTable("applicability_rules", {
  ruleId: text("rule_id").primaryKey(),
  ruleName: text("rule_name").notNull(),
  conditionExpression: text("condition_expression").notNull(),
  ruleAction: text("rule_action").notNull(),
  targetId: text("target_id").notNull(),
  rationale: text("rationale"),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

// ============================================================================
// WP02: Onboarding & Conditional Questionnaires
// ============================================================================

export const questionnaires = pgTable("questionnaires", {
  questionnaireId: text("questionnaire_id").primaryKey(),
  title: text("title").notNull(),
  scope: text("scope").notNull(),
  appliesToCategoryId: text("applies_to_category_id"),
  version: text("version").notNull().default("1.0"),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

export const questions = pgTable("questions", {
  questionId: text("question_id").primaryKey(),
  questionnaireId: text("questionnaire_id")
    .notNull()
    .references(() => questionnaires.questionnaireId),
  sectionName: text("section_name").notNull(),
  displayOrder: integer("display_order").notNull(),
  questionText: text("question_text").notNull(),
  helpText: text("help_text"),
  answerType: text("answer_type").notNull(),
  isRequired: boolean("is_required").notNull().default(true),
  allowUnsure: boolean("allow_unsure").notNull().default(false),
  unsureCompanionGuidance: text("unsure_companion_guidance"),
  version: text("version").notNull().default("1.0"),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

export const answerOptions = pgTable("answer_options", {
  optionId: text("option_id").primaryKey(),
  questionId: text("question_id")
    .notNull()
    .references(() => questions.questionId),
  optionLabel: text("option_label").notNull(),
  optionValue: text("option_value").notNull(),
  displayOrder: integer("display_order").notNull(),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

export const branchingRules = pgTable("branching_rules", {
  ruleId: text("rule_id").primaryKey(),
  targetQuestionId: text("target_question_id")
    .notNull()
    .references(() => questions.questionId),
  conditionQuestionId: text("condition_question_id")
    .notNull()
    .references(() => questions.questionId),
  operator: text("operator").notNull(),
  conditionValue: text("condition_value").notNull(),
  action: text("action").notNull(),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

export const ruleActions = pgTable("rule_actions", {
  actionId: text("action_id").primaryKey(),
  questionId: text("question_id")
    .notNull()
    .references(() => questions.questionId),
  operator: text("operator").notNull(),
  matchValue: text("match_value").notNull(),
  action: text("action").notNull(),
  targetRef: text("target_ref").notNull(),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

// ============================================================================
// WP13: Roles, Permissions Matrix & Customer Journeys
// ============================================================================

export const projectRoles = pgTable("project_roles", {
  roleId: text("role_id").primaryKey(),
  roleName: text("role_name").notNull(),
  roleScope: text("role_scope").notNull(),
  description: text("description").notNull(),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

export const modulePermissions = pgTable("module_permissions", {
  permId: text("perm_id").primaryKey(),
  roleId: text("role_id")
    .notNull()
    .references(() => projectRoles.roleId),
  moduleName: text("module_name").notNull(),
  resourceName: text("resource_name").notNull(),
  canView: boolean("can_view").notNull().default(false),
  canCreate: boolean("can_create").notNull().default(false),
  canEdit: boolean("can_edit").notNull().default(false),
  canApprove: boolean("can_approve").notNull().default(false),
  canDelete: boolean("can_delete").notNull().default(false),
  scopeConstraint: text("scope_constraint"),
  hiddenFields: text("hidden_fields"),
  approvalStatus: text("approval_status").notNull().default("Draft"),
});

// ============================================================================
// Identity, Organisations & Live Projects
// ============================================================================

export const users = pgTable("users", {
  userId: text("user_id").primaryKey(),
  email: text("email").notNull().unique(),
  fullName: text("full_name").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const organisations = pgTable("organisations", {
  organisationId: text("organisation_id").primaryKey(),
  name: text("name").notNull(),
  brandColour: text("brand_colour"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const projects = pgTable("projects", {
  projectId: text("project_id").primaryKey(),
  title: text("title").notNull(),
  postcodeArea: text("postcode_area"),
  propertyTypeId: text("property_type_id").references(() => propertyTypes.propertyTypeId),
  startingStageId: text("starting_stage_id").references(() => startingStages.startingStageId),
  deliveryMethodId: text("delivery_method_id").references(() => deliveryMethods.deliveryMethodId),
  occupancyId: text("occupancy_id").references(() => propertyOccupancy.occupancyId),
  sourceTemplateVersion: text("source_template_version").notNull().default("1.0"),
  originalBudgetPence: bigint("original_budget_pence", { mode: "number" }).notNull().default(0),
  contingencyPence: bigint("contingency_pence", { mode: "number" }).notNull().default(0),
  committedPence: bigint("committed_pence", { mode: "number" }).notNull().default(0),
  paidPence: bigint("paid_pence", { mode: "number" }).notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const projectMemberships = pgTable(
  "project_memberships",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.projectId),
    userId: text("user_id")
      .notNull()
      .references(() => users.userId),
    roleId: text("role_id")
      .notNull()
      .references(() => projectRoles.roleId),
    organisationId: text("organisation_id").references(() => organisations.organisationId),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.userId] })]
);

export const projectCategories = pgTable(
  "project_categories",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.projectId),
    categoryId: text("category_id")
      .notNull()
      .references(() => mainCategories.categoryId),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.categoryId] })]
);

export const projectStages = pgTable("project_stages", {
  projectStageId: text("project_stage_id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.projectId),
  sourceStageId: text("source_stage_id")
    .notNull()
    .references(() => masterStages.stageId),
  stageName: text("stage_name").notNull(),
  stageOrder: integer("stage_order").notNull(),
  status: text("status").notNull().default("planned"),
});

export const variations = pgTable("variations", {
  variationId: text("variation_id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.projectId),
  referenceCode: text("reference_code").notNull(),
  title: text("title").notNull(),
  amountPence: bigint("amount_pence", { mode: "number" }).notNull(),
  status: text("status").notNull().default("Draft"),
  raisedByUserId: text("raised_by_user_id")
    .notNull()
    .references(() => users.userId),
  approvedByUserId: text("approved_by_user_id").references(() => users.userId),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const auditLogs = pgTable("audit_logs", {
  auditId: text("audit_id").primaryKey(),
  projectId: text("project_id"),
  actorUserId: text("actor_user_id").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  payload: jsonb("payload"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
