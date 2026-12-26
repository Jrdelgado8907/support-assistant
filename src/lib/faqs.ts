import type { Db } from "./db";
import { toVector, type Embedder } from "./embed";
import type { Lang } from "./intent";

export interface FaqInput {
  id: string;
  answer: { es: string; en: string };
  questions: { es: string[]; en: string[] };
  tags?: string[];
}

export interface FaqRow {
  id: string;
  answer_es: string;
  answer_en: string;
  tags: string[];
  active: boolean;
  phrasings: number;
}

export async function upsertFaq(db: Db, embed: Embedder, faq: FaqInput) {
  if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(faq.id)) throw new Error(`Bad FAQ id: ${faq.id}`);
  await db.query(
    `insert into faqs (id, answer_es, answer_en, tags) values ($1, $2, $3, $4)
     on conflict (id) do update set answer_es = excluded.answer_es, answer_en = excluded.answer_en,
       tags = excluded.tags, updated_at = now()`,
    [faq.id, faq.answer.es, faq.answer.en, faq.tags ?? []],
  );
  const items: { lang: Lang; text: string }[] = [
    ...faq.questions.es.map((text) => ({ lang: "es" as const, text })),
    ...faq.questions.en.map((text) => ({ lang: "en" as const, text })),
  ];
  if (items.length === 0) return;
  const vectors = await embed(items.map((i) => i.text));
  for (let i = 0; i < items.length; i++) {
    await insertPhrasing(db, faq.id, items[i].lang, items[i].text, vectors[i]);
  }
}

async function insertPhrasing(db: Db, faqId: string, lang: Lang, text: string, v: number[]) {
  await db.query(
    `insert into faq_phrasings (faq_id, lang, text, embedding) values ($1, $2, $3, $4::vector)
     on conflict (faq_id, lang, text) do nothing`,
    [faqId, lang, text.trim(), toVector(v)],
  );
}

/** Teach an existing FAQ a new way of asking (e.g. from a resolved ticket). */
export async function addPhrasing(db: Db, embed: Embedder, faqId: string, lang: Lang, text: string) {
  const [v] = await embed([text]);
  await insertPhrasing(db, faqId, lang, text, v);
}

export async function listFaqs(db: Db): Promise<FaqRow[]> {
  return db.query<FaqRow>(
    `select f.id, f.answer_es, f.answer_en, f.tags, f.active, count(p.id)::int as phrasings
     from faqs f left join faq_phrasings p on p.faq_id = f.id
     group by f.id order by f.id`,
  );
}

export async function faqExists(db: Db, id: string): Promise<boolean> {
  return (await db.query("select 1 from faqs where id = $1", [id])).length > 0;
}
