import { handle, MAX_MESSAGE } from "@/lib/assistant";
import { getDb } from "@/lib/db";
import { ollamaEmbedder } from "@/lib/embed";
import { clientKey, rateLimited } from "@/lib/http";

export async function POST(req: Request) {
  if (rateLimited(clientKey(req))) {
    return Response.json({ error: "too_many_requests" }, { status: 429 });
  }
  const body = (await req.json().catch(() => null)) as { text?: unknown; lang?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text || text.length > MAX_MESSAGE) {
    return Response.json({ error: `text must be 1-${MAX_MESSAGE} characters` }, { status: 400 });
  }
  const lang = body?.lang === "es" || body?.lang === "en" ? body.lang : undefined;
  try {
    const db = await getDb();
    const r = await handle(db, ollamaEmbedder, { text, lang, source: "web" });
    return Response.json({ reply: r.reply, type: r.decision.type, ticketId: r.ticketId ?? null });
  } catch (err) {
    console.error("ask failed", err);
    return Response.json({ error: "assistant_unavailable" }, { status: 503 });
  }
}
