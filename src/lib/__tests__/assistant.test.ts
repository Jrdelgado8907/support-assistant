import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decide, handle, replyText, type Decision } from "../assistant";
import type { Db } from "../db";
import { addPhrasing, upsertFaq, type FaqInput } from "../faqs";
import { listTickets } from "../tickets";
import { fakeEmbedder, testDb } from "./helpers";

let db: Db;
const faqs = JSON.parse(fs.readFileSync("data/demo/faq.json", "utf8")) as FaqInput[];

beforeAll(async () => {
  db = await testDb();
  for (const f of faqs) await upsertFaq(db, fakeEmbedder, f);
});
afterAll(() => db.close());

describe("decide", () => {
  it("answers a known question with the approved answer", async () => {
    const d = await decide(db, fakeEmbedder, "How do I reset my password?", { threshold: 0.5 });
    expect(d.type).toBe("answer");
    if (d.type === "answer") expect(d.match.faqId).toBe("password-reset");
  });

  it("opens a question ticket when nothing is close enough", async () => {
    const d = await decide(db, fakeEmbedder, "¿Qué opinan del bitcoin?", { threshold: 0.5 });
    expect(d).toMatchObject({ type: "ticket", kind: "question", lang: "es" });
  });

  it("opens a problem ticket even when an FAQ matches", async () => {
    const d = await decide(db, fakeEmbedder, "I can't log in, I forgot my password", { threshold: 0.3 });
    expect(d).toMatchObject({ type: "ticket", kind: "problem" });
    if (d.type === "ticket") expect(d.suggestion?.faqId).toBe("password-reset");
  });

  it("greets without searching", async () => {
    expect(await decide(db, fakeEmbedder, "Hola!")).toEqual({ type: "greeting", lang: "es" });
  });

  it("rejects empty messages", async () => {
    await expect(decide(db, fakeEmbedder, "   ")).rejects.toThrow();
  });
});

describe("handle", () => {
  it("stores the ticket and puts its number in the reply", async () => {
    const r = await handle(db, fakeEmbedder, { text: "¿Tienen servidor de Discord?", source: "web" });
    expect(r.ticketId).toBeGreaterThan(0);
    expect(r.reply).toContain(`#${r.ticketId}`);
    const open = await listTickets(db, "open");
    expect(open.some((t) => t.id === r.ticketId && t.kind === "question")).toBe(true);
  });

  it("learns: a ticket question added as phrasing is answered next time", async () => {
    const q = "¿Dónde está el diploma del curso?";
    expect((await decide(db, fakeEmbedder, q, { threshold: 0.9 })).type).toBe("ticket");
    await addPhrasing(db, fakeEmbedder, "certificate", "es", q);
    const d = await decide(db, fakeEmbedder, q, { threshold: 0.9 });
    expect(d.type === "answer" && d.match.faqId).toBe("certificate");
  });
});

describe("replyText", () => {
  const match = { faqId: "x", answer: { es: "Respuesta", en: "Answer" }, score: 0.9 };
  const all: Decision[] = [
    { type: "greeting", lang: "es" },
    { type: "greeting", lang: "en" },
    { type: "ticket", lang: "es", kind: "question" },
    { type: "ticket", lang: "en", kind: "question" },
    { type: "ticket", lang: "es", kind: "problem", suggestion: match },
    { type: "ticket", lang: "en", kind: "problem" },
  ];

  it("replies in the person's language", () => {
    expect(replyText({ type: "answer", lang: "en", match })).toBe("Answer");
    expect(replyText({ type: "answer", lang: "es", match })).toBe("Respuesta");
  });

  // House rule: users never read "bot" or "AI/IA" in a reply.
  it.each(all)("never calls itself a bot or AI (%o)", (d) => {
    expect(replyText(d, 7)).not.toMatch(/\b(bot|chatbot|ia|ai|inteligencia artificial)\b/i);
  });
});
