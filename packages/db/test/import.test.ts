import path from "node:path";
import { describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../src/schema";
import { INIT_SQL } from "../src/ddl";
import { importFounderPackages } from "../src/import-wp";

describe("Founder Work Package CSV Importer", () => {
  it("imports WP01, WP02, and WP13 CSVs cleanly with zero errors", async () => {
    const client = new PGlite();
    await client.exec(INIT_SQL);
    const db = drizzle(client, { schema });
    const templatesRoot = path.resolve(__dirname, "../../../templates");
    const report = await importFounderPackages(db, templatesRoot);

    expect(report.errors).toEqual([]);
    expect(report.importedCounts["main_categories"]).toBe(13);
    expect(report.importedCounts["master_stages"]).toBe(10);
    expect(report.importedCounts["questions"]).toBe(5);
    expect(report.importedCounts["project_roles"]).toBe(7);
  });
});
