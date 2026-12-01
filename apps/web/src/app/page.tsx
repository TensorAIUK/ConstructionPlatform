import path from "node:path";
import { loadSeededPreviewData } from "@cp/db";
import { PlatformPreview } from "@/components/PlatformPreview";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const templatesRoot = path.resolve(process.cwd(), "../../templates");
  const { categories, stageMaps } = await loadSeededPreviewData(templatesRoot);

  const roles = [
    {
      roleId: "ROLE_HOME_OWNER",
      roleName: "Homeowner (Owner)",
      canViewBudget: true,
      canApproveVariations: true,
      canViewDrawings: "All Revisions",
    },
    {
      roleId: "ROLE_MAIN_CONT",
      roleName: "Main Contractor",
      canViewBudget: false,
      canApproveVariations: false,
      canViewDrawings: "Issued Only",
    },
    {
      roleId: "ROLE_SUBCONT",
      roleName: "Subcontractor",
      canViewBudget: false,
      canApproveVariations: false,
      canViewDrawings: "Issued Only (Assigned)",
    },
  ];

  return (
    <main className="container">
      <header style={{ marginBottom: 24 }}>
        <span className="badge badge-blue">Phase 0–1 Foundation</span>
        <h1 style={{ margin: "8px 0 6px", fontSize: 28 }}>
          Construction Platform — Project Hub
        </h1>
        <p style={{ margin: 0, color: "#475569", fontSize: 15 }}>
          Live preview powered by the WP01, WP02, and WP13 founder work package CSVs, Drizzle PostgreSQL schema, and server-side RBAC engine.
        </p>
      </header>

      <PlatformPreview
        categories={categories}
        stageMaps={stageMaps}
        roles={roles}
      />
    </main>
  );
}
