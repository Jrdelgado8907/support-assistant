import { cfg } from "./config";
import type { Db } from "./db";
import { toVector, type Embedder } from "./embed";
import { detectLang, isGreeting, isProblemReport, type Lang } from "./intent";
import { createTicket, type TicketSource } from "./tickets";

export interface Match {
  faqId: string;
  answer: { es: string; en: string };
  score: number;
}

export type Decision =
  | { type: "greeting"; lang: Lang }
  | { type: "answer"; lang: Lang; match: Match }
  | { type: "ticket"; lang: Lang; kind: "question" | "problem"; best?: Match; suggestion?: Match };

export const MAX_MESSAGE = 1000;

/** Closest FAQs by meaning: best phrasing per FAQ, highest cosine similarity first. */
export async function findMatches(db: Db, embed: Embedder, text: string, limit = 3): Promise<Match[]> {
  const [v] = await embed([text]);
  const rows = await db.query<{ id: string; answer_es: string; answer_en: string; score: number }>(
    `select f.id, f.answer_es, f.answer_en, max(1 - (p.embedding <=> $1::vector)) as score
     from faq_phrasings p join faqs f on f.id = p.faq_id
     where f.active
     group by f.id, f.answer_es, f.answer_en
     order by score desc
     limit $2`,
    [toVector(v), limit],
  );
  return rows.map((r) => ({
    faqId: r.id,
    answer: { es: r.answer_es, en: r.answer_en },
    score: Number(r.score),
  }));
}

/**
 * Pure decision, no side effects: evals call this directly.
 * Never writes an answer of its own; it only returns answers a person approved.
 */
export async function decide(
  db: Db,
  embed: Embedder,
  text: string,
  opts: { threshold?: number; lang?: Lang } = {},
): Promise<Decision> {
  const clean = text.trim().slice(0, MAX_MESSAGE);
  if (!clean) throw new Error("Empty message");
  const lang = opts.lang ?? detectLang(clean);
  if (isGreeting(clean)) return { type: "greeting", lang };

  const threshold = opts.threshold ?? cfg().matchThreshold;
  const [best] = await findMatches(db, embed, clean, 1);
  const confident = best && best.score >= threshold ? best : undefined;

  if (isProblemReport(clean)) return { type: "ticket", lang, kind: "problem", best, suggestion: confident };
  if (confident) return { type: "answer", lang, match: confident };
  return { type: "ticket", lang, kind: "question", best };
}

export function replyText(d: Decision, ticketId?: number): string {
  const es = d.lang === "es";
  switch (d.type) {
    case "greeting":
      return es ? "¡Hola! Escribe tu duda y te respondo." : "Hi! Type your question and I'll help.";
    case "answer":
      return es ? d.match.answer.es : d.match.answer.en;
    case "ticket": {
      const ref = ticketId ? ` (ticket #${ticketId})` : "";
      if (d.kind === "problem") {
        const base = es
          ? `Siento el problema. Ya lo anoté para el equipo${ref} y te escribirán pronto.`
          : `Sorry about that. I've passed it to the team${ref} and they'll get back to you soon.`;
        if (!d.suggestion) return base;
        const tip = es ? d.suggestion.answer.es : d.suggestion.answer.en;
        return `${base}\n\n${es ? "Mientras tanto, esto puede ayudarte:" : "In the meantime, this may help:"}\n${tip}`;
      }
      return es
        ? `Todavía no tengo esa respuesta. Ya la anoté para el equipo${ref} y te responderán pronto.`
        : `I don't have that answer yet. I've passed it to the team${ref} and they'll reply soon.`;
    }
  }
}

export interface HandleInput {
  text: string;
  source: TicketSource;
  userRef?: string;
  lang?: Lang;
  slack?: { channel: string; ts: string };
}

export interface HandleResult {
  decision: Decision;
  reply: string;
  ticketId?: number;
}

/** Decide, open a ticket when needed, log the interaction, build the reply. */
export async function handle(db: Db, embed: Embedder, input: HandleInput): Promise<HandleResult> {
  const message = input.text.trim().slice(0, MAX_MESSAGE);
  const decision = await decide(db, embed, message, { lang: input.lang });
  let ticketId: number | undefined;
  if (decision.type === "ticket") {
    ticketId = await createTicket(db, {
      source: input.source,
      userRef: input.userRef,
      lang: decision.lang,
      kind: decision.kind,
      message,
      suggestedFaqId: decision.best?.faqId,
      score: decision.best?.score,
      slackChannel: input.slack?.channel,
      slackTs: input.slack?.ts,
    });
  }
  const match = decision.type === "answer" ? decision.match : decision.type === "ticket" ? decision.best : undefined;
  await db.query(
    `insert into interactions (source, lang, message, decision, faq_id, score, ticket_id)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [
      input.source,
      decision.lang,
      message,
      decision.type === "ticket" ? `ticket:${decision.kind}` : decision.type,
      match?.faqId ?? null,
      match?.score ?? null,
      ticketId ?? null,
    ],
  );
  return { decision, reply: replyText(decision, ticketId), ticketId };
}
