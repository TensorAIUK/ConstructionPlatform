import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./schema";
import { INIT_SQL } from "./ddl";
import { importFounderPackages } from "./import-wp";

async function main() {
  const client = new PGlite();
  await client.exec(INIT_SQL);
  const db = drizzle(client, { schema });
  const templatesRoot = path.resolve(import.meta.dirname, "../../../templates");
  const report = await importFounderPackages(db, templatesRoot);
  console.log("Founder Work Package Import Report:");
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
