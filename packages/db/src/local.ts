import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import * as schema from "./schema";
import { INIT_SQL } from "./ddl";
import { importFounderPackages } from "./import-wp";

export async function loadSeededPreviewData(templatesRoot: string) {
  const client = new PGlite();
  await client.exec(INIT_SQL);
  const db = drizzle(client, { schema });
  await importFounderPackages(db, templatesRoot);

  const categories = await db.select().from(schema.mainCategories);
  const stageMaps = await db
    .select({
      categoryId: schema.categoryStageMap.categoryId,
      stageId: schema.masterStages.stageId,
      stageName: schema.masterStages.stageName,
      defaultOrder: schema.masterStages.defaultOrder,
    })
    .from(schema.categoryStageMap)
    .innerJoin(
      schema.masterStages,
      eq(schema.categoryStageMap.stageId, schema.masterStages.stageId)
    );

  return { categories, stageMaps };
}
