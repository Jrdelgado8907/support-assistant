import type { NextRequest } from "next/server";
import { cfg } from "@/lib/config";
import { getDb } from "@/lib/db";
import { ollamaEmbedder } from "@/lib/embed";
import { addPhrasing, faqExists, upsertFaq } from "@/lib/faqs";
import { adminDenied } from "@/lib/http";
import { postSlackMessage } from "@/lib/slack";
import { getTicket, updateTicket, type TicketStatus } from "@/lib/tickets";

interface PatchBody {
  status?: TicketStatus;
  /** Reply sent to the person (Slack thread) and stored on the ticket. */
  resolution?: string;
  /** Teach the assistant: this ticket's question belongs to an FAQ. */
  learn?: { faqId: string } | { newFaq: { id: string; answer_es: string; answer_en: string } };
}

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/tickets/[id]">) {
  const denied = adminDenied(req);
  if (denied) return denied;
  const id = Number((await ctx.params).id);
  const body = (await req.json().catch(() => null)) as PatchBody | null;
  if (!Number.isInteger(id) || !body) return Response.json({ error: "bad request" }, { status: 400 });
  if (body.status && !["open", "in_progress", "closed"].includes(body.status)) {
    return Response.json({ error: "bad status" }, { status: 400 });
  }

  const db = await getDb();
  const ticket = await getTicket(db, id);
  if (!ticket) return Response.json({ error: "not found" }, { status: 404 });

  try {
    if (body.learn && "faqId" in body.learn) {
      if (!(await faqExists(db, body.learn.faqId))) {
        return Response.json({ error: "unknown faq" }, { status: 400 });
      }
      await addPhrasing(db, ollamaEmbedder, body.learn.faqId, ticket.lang, ticket.message);
    } else if (body.learn && "newFaq" in body.learn) {
      const f = body.learn.newFaq;
      if (!f.answer_es?.trim() || !f.answer_en?.trim()) {
        return Response.json({ error: "new FAQ needs both answers (es + en)" }, { status: 400 });
      }
      await upsertFaq(db, ollamaEmbedder, {
        id: f.id,
        answer: { es: f.answer_es.trim(), en: f.answer_en.trim() },
        questions: { es: ticket.lang === "es" ? [ticket.message] : [], en: ticket.lang === "en" ? [ticket.message] : [] },
      });
    }
  } catch (err) {
    return Response.json({ error: String(err instanceof Error ? err.message : err) }, { status: 400 });
  }

  const updated = await updateTicket(db, id, { status: body.status, resolution: body.resolution?.trim() || undefined });

  let notified = false;
  const token = cfg().slackBotToken;
  if (body.resolution?.trim() && token && ticket.slack_channel) {
    try {
      await postSlackMessage(token, ticket.slack_channel, body.resolution.trim(), ticket.slack_ts ?? undefined);
      notified = true;
    } catch (err) {
      console.error("slack notify failed", err);
    }
  }
  return Response.json({ ticket: updated, notified });
}
