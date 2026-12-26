import { cfg } from "./config";

/** Turns texts into vectors. Swappable so tests run without Ollama. */
export type Embedder = (texts: string[]) => Promise<number[][]>;

export const ollamaEmbedder: Embedder = async (texts) => {
  const c = cfg();
  const res = await fetch(`${c.ollamaUrl}/api/embed`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: c.embedModel,
      input: texts,
      keep_alive: "10m",
      options: c.embedUseGpu ? {} : { num_gpu: 0 },
    }),
  });
  if (!res.ok) {
    throw new Error(`Ollama embed failed (${res.status}): ${await res.text()}`);
  }
  const { embeddings } = (await res.json()) as { embeddings: number[][] };
  for (const e of embeddings) {
    if (e.length !== c.embedDim) {
      throw new Error(`Model ${c.embedModel} returned ${e.length} dims, schema expects ${c.embedDim}`);
    }
  }
  return embeddings;
};

/** pgvector text literal, cast with ::vector in SQL. */
export function toVector(v: number[]): string {
  return `[${v.join(",")}]`;
}
