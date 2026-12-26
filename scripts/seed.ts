// Usage: npm run seed [-- path/to/faq.json]   (stop `npm run dev` first when using local PGlite)
import fs from "node:fs";
import path from "node:path";
import { getDb } from "../src/lib/db";
import { ollamaEmbedder } from "../src/lib/embed";
import { upsertFaq, type FaqInput } from "../src/lib/faqs";

async function main() {
  const file = path.resolve(process.argv[2] ?? "data/demo/faq.json");
  const faqs = JSON.parse(fs.readFileSync(file, "utf8")) as FaqInput[];
  const db = await getDb();
  for (const faq of faqs) {
    await upsertFaq(db, ollamaEmbedder, faq);
    console.log(`  ✓ ${faq.id}`);
  }
  console.log(`Seeded ${faqs.length} FAQs from ${path.relative(process.cwd(), file)}`);
  await db.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
