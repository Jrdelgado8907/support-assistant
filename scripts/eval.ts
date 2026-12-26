// Usage: npm run eval [-- --faq data/demo/faq.json --cases evals/cases.json --min 0.9]
// Hermetic: builds a fresh in-memory database, so it never touches real tickets.
import fs from "node:fs";
import path from "node:path";
import { decide, type Decision } from "../src/lib/assistant";
import { cfg } from "../src/lib/config";
import { createPgliteDb, migrate } from "../src/lib/db";
import { ollamaEmbedder, type Embedder } from "../src/lib/embed";
import { upsertFaq, type FaqInput } from "../src/lib/faqs";

interface Case {
  q: string;
  expect: string; // faq id | "ticket" | "ticket:problem" | "greeting"
}

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

function label(d: Decision): string {
  if (d.type === "answer") return d.match.faqId;
  if (d.type === "ticket") return d.kind === "problem" ? "ticket:problem" : "ticket";
  return "greeting";
}

/** Memoize: the threshold sweep re-runs every case without re-embedding. */
function cached(embed: Embedder): Embedder {
  const memo = new Map<string, number[]>();
  return async (texts) => {
    const missing = texts.filter((t) => !memo.has(t));
    if (missing.length) {
      const vs = await embed(missing);
      missing.forEach((t, i) => memo.set(t, vs[i]));
    }
    return texts.map((t) => memo.get(t)!);
  };
}

async function run(db: Awaited<ReturnType<typeof createPgliteDb>>, embed: Embedder, cases: Case[], threshold: number) {
  const results = [];
  for (const c of cases) {
    const d = await decide(db, embed, c.q, { threshold });
    const got = label(d);
    const score = d.type === "answer" ? d.match.score : d.type === "ticket" ? d.best?.score : undefined;
    results.push({ ...c, got, score, ok: got === c.expect });
  }
  return results;
}

async function main() {
  const faqFile = path.resolve(arg("faq", "data/demo/faq.json"));
  const casesFile = path.resolve(arg("cases", "evals/cases.json"));
  const min = Number(arg("min", "0.9"));
  const threshold = Number(arg("threshold", String(cfg().matchThreshold)));

  const faqs = JSON.parse(fs.readFileSync(faqFile, "utf8")) as FaqInput[];
  const cases = JSON.parse(fs.readFileSync(casesFile, "utf8")) as Case[];
  const embed = cached(ollamaEmbedder);

  const db = await createPgliteDb();
  await migrate(db);
  for (const f of faqs) await upsertFaq(db, embed, f);

  const t0 = Date.now();
  const results = await run(db, embed, cases, threshold);
  const ms = Date.now() - t0;
  const passed = results.filter((r) => r.ok).length;
  const accuracy = passed / results.length;

  console.log(`\nModel ${cfg().embedModel} · threshold ${threshold} · ${results.length} cases · ${ms} ms\n`);
  for (const r of results) {
    const s = r.score === undefined ? "  -  " : r.score.toFixed(3);
    console.log(`${r.ok ? "PASS" : "FAIL"}  ${s}  ${r.q}${r.ok ? "" : `   (expected ${r.expect}, got ${r.got})`}`);
  }
  // Wrong answers are worse than unnecessary tickets: count them apart.
  const wrongAnswers = results.filter((r) => !r.ok && r.got !== "ticket" && r.got !== "ticket:problem").length;
  console.log(`\nAccuracy ${(accuracy * 100).toFixed(1)}% (${passed}/${results.length}) · wrong answers: ${wrongAnswers}`);

  console.log("\nThreshold sweep:");
  for (let t = 0.55; t <= 0.851; t += 0.025) {
    const r = await run(db, embed, cases, t);
    const ok = r.filter((x) => x.ok).length;
    const wrong = r.filter((x) => !x.ok && x.got !== "ticket" && x.got !== "ticket:problem").length;
    console.log(`  ${t.toFixed(3)}  accuracy ${((ok / r.length) * 100).toFixed(1).padStart(5)}%  wrong answers ${wrong}`);
  }
  await db.close();
  if (accuracy < min) {
    console.error(`\nBelow the ${min * 100}% bar.`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
