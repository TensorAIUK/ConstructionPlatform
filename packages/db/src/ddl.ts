export const INIT_SQL = `
CREATE TABLE IF NOT EXISTS main_categories (
  category_id TEXT PRIMARY KEY,
  category_name TEXT NOT NULL,
  description TEXT,
  display_order INTEGER NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  version TEXT NOT NULL DEFAULT '1.0',
  approval_status TEXT NOT NULL DEFAULT 'Draft',
  approved_by TEXT,
  approved_date TEXT
);

CREATE TABLE IF NOT EXISTS subcategories (
  subcategory_id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES main_categories(category_id),
  subcategory_name TEXT NOT NULL,
  requires_planning_check BOOLEAN NOT NULL DEFAULT FALSE,
  requires_building_regs_check BOOLEAN NOT NULL DEFAULT FALSE,
  display_order INTEGER NOT NULL,
  version TEXT NOT NULL DEFAULT '1.0',
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS master_stages (
  stage_id TEXT PRIMARY KEY,
  stage_code TEXT NOT NULL,
  stage_name TEXT NOT NULL,
  description TEXT,
  default_order INTEGER NOT NULL,
  version TEXT NOT NULL DEFAULT '1.0',
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS category_stage_map (
  map_id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES main_categories(category_id),
  stage_id TEXT NOT NULL REFERENCES master_stages(stage_id),
  stage_order INTEGER NOT NULL,
  is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS property_types (
  property_type_id TEXT PRIMARY KEY,
  property_type_name TEXT NOT NULL,
  typical_constraints TEXT,
  display_order INTEGER NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS starting_stages (
  starting_stage_id TEXT PRIMARY KEY,
  starting_stage_name TEXT NOT NULL,
  maps_to_stage_id TEXT NOT NULL REFERENCES master_stages(stage_id),
  display_order INTEGER NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS delivery_methods (
  delivery_method_id TEXT PRIMARY KEY,
  delivery_method_name TEXT NOT NULL,
  description TEXT,
  display_order INTEGER NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS property_occupancy (
  occupancy_id TEXT PRIMARY KEY,
  occupancy_name TEXT NOT NULL,
  programme_impact_note TEXT,
  display_order INTEGER NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS additional_classifications (
  classification_id TEXT PRIMARY KEY,
  group_name TEXT NOT NULL,
  classification_name TEXT NOT NULL,
  allows_multiple BOOLEAN NOT NULL DEFAULT TRUE,
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS applicability_rules (
  rule_id TEXT PRIMARY KEY,
  rule_name TEXT NOT NULL,
  condition_expression TEXT NOT NULL,
  rule_action TEXT NOT NULL,
  target_id TEXT NOT NULL,
  rationale TEXT,
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS questionnaires (
  questionnaire_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  scope TEXT NOT NULL,
  applies_to_category_id TEXT,
  version TEXT NOT NULL DEFAULT '1.0',
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS questions (
  question_id TEXT PRIMARY KEY,
  questionnaire_id TEXT NOT NULL REFERENCES questionnaires(questionnaire_id),
  section_name TEXT NOT NULL,
  display_order INTEGER NOT NULL,
  question_text TEXT NOT NULL,
  help_text TEXT,
  answer_type TEXT NOT NULL,
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  allow_unsure BOOLEAN NOT NULL DEFAULT FALSE,
  unsure_companion_guidance TEXT,
  version TEXT NOT NULL DEFAULT '1.0',
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS answer_options (
  option_id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES questions(question_id),
  option_label TEXT NOT NULL,
  option_value TEXT NOT NULL,
  display_order INTEGER NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS branching_rules (
  rule_id TEXT PRIMARY KEY,
  target_question_id TEXT NOT NULL REFERENCES questions(question_id),
  condition_question_id TEXT NOT NULL REFERENCES questions(question_id),
  operator TEXT NOT NULL,
  condition_value TEXT NOT NULL,
  action TEXT NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS rule_actions (
  action_id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES questions(question_id),
  operator TEXT NOT NULL,
  match_value TEXT NOT NULL,
  action TEXT NOT NULL,
  target_ref TEXT NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS project_roles (
  role_id TEXT PRIMARY KEY,
  role_name TEXT NOT NULL,
  role_scope TEXT NOT NULL,
  description TEXT NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS module_permissions (
  perm_id TEXT PRIMARY KEY,
  role_id TEXT NOT NULL REFERENCES project_roles(role_id),
  module_name TEXT NOT NULL,
  resource_name TEXT NOT NULL,
  can_view BOOLEAN NOT NULL DEFAULT FALSE,
  can_create BOOLEAN NOT NULL DEFAULT FALSE,
  can_edit BOOLEAN NOT NULL DEFAULT FALSE,
  can_approve BOOLEAN NOT NULL DEFAULT FALSE,
  can_delete BOOLEAN NOT NULL DEFAULT FALSE,
  scope_constraint TEXT,
  hidden_fields TEXT,
  approval_status TEXT NOT NULL DEFAULT 'Draft'
);

CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organisations (
  organisation_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brand_colour TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
  project_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  postcode_area TEXT,
  property_type_id TEXT REFERENCES property_types(property_type_id),
  starting_stage_id TEXT REFERENCES starting_stages(starting_stage_id),
  delivery_method_id TEXT REFERENCES delivery_methods(delivery_method_id),
  occupancy_id TEXT REFERENCES property_occupancy(occupancy_id),
  source_template_version TEXT NOT NULL DEFAULT '1.0',
  original_budget_pence BIGINT NOT NULL DEFAULT 0,
  contingency_pence BIGINT NOT NULL DEFAULT 0,
  committed_pence BIGINT NOT NULL DEFAULT 0,
  paid_pence BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_memberships (
  project_id TEXT NOT NULL REFERENCES projects(project_id),
  user_id TEXT NOT NULL REFERENCES users(user_id),
  role_id TEXT NOT NULL REFERENCES project_roles(role_id),
  organisation_id TEXT REFERENCES organisations(organisation_id),
  PRIMARY KEY (project_id, user_id)
);

CREATE TABLE IF NOT EXISTS project_categories (
  project_id TEXT NOT NULL REFERENCES projects(project_id),
  category_id TEXT NOT NULL REFERENCES main_categories(category_id),
  PRIMARY KEY (project_id, category_id)
);

CREATE TABLE IF NOT EXISTS project_stages (
  project_stage_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(project_id),
  source_stage_id TEXT NOT NULL REFERENCES master_stages(stage_id),
  stage_name TEXT NOT NULL,
  stage_order INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'planned'
);

CREATE TABLE IF NOT EXISTS variations (
  variation_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(project_id),
  reference_code TEXT NOT NULL,
  title TEXT NOT NULL,
  amount_pence BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Draft',
  raised_by_user_id TEXT NOT NULL REFERENCES users(user_id),
  approved_by_user_id TEXT REFERENCES users(user_id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  audit_id TEXT PRIMARY KEY,
  project_id TEXT,
  actor_user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  payload JSONB,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
`;
