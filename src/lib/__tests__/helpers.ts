import { createPgliteDb, migrate, type Db } from "../db";
import type { Embedder } from "../embed";
import { normalize } from "../intent";

/** Deterministic bag-of-words embedder: shared words = similar vectors. No Ollama needed. */
export const fakeEmbedder: Embedder = async (texts) =>
  texts.map((t) => {
    const v = new Array(1024).fill(0);
    for (const w of normalize(t).split(/[^a-z0-9]+/).filter((x) => x.length > 2)) {
      let h = 0;
      for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) % 1024;
      v[h] += 1;
    }
    if (v.every((x) => x === 0)) v[0] = 1;
    const n = Math.hypot(...v);
    return v.map((x) => x / n);
  });

export async function testDb(): Promise<Db> {
  const db = await createPgliteDb();
  await migrate(db);
  return db;
}
