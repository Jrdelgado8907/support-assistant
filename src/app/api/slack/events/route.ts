import { after } from "next/server";
import { handle } from "@/lib/assistant";
import { cfg } from "@/lib/config";
import { getDb } from "@/lib/db";
import { ollamaEmbedder } from "@/lib/embed";
import { cleanMention, postSlackMessage, verifySlackSignature } from "@/lib/slack";

interface SlackEvent {
  type: string;
  channel_type?: string;
  channel: string;
  user?: string;
  text?: string;
  ts: string;
  thread_ts?: string;
  bot_id?: string;
  subtype?: string;
}

/** Slack Events API: answers @mentions and direct messages, in the same thread. */
export async function POST(req: Request) {
  const { slackSigningSecret, slackBotToken } = cfg();
  if (!slackSigningSecret || !slackBotToken) {
    return Response.json({ error: "Slack not configured" }, { status: 503 });
  }
  const body = await req.text();
  const valid = verifySlackSignature({
    signingSecret: slackSigningSecret,
    timestamp: req.headers.get("x-slack-request-timestamp"),
    signature: req.headers.get("x-slack-signature"),
    body,
  });
  if (!valid) return new Response("invalid signature", { status: 401 });

  const payload = JSON.parse(body) as { type: string; challenge?: string; event?: SlackEvent };
  if (payload.type === "url_verification") return Response.json({ challenge: payload.challenge });

  // Slack retries when we are slow; the first delivery is already being handled.
  if (req.headers.get("x-slack-retry-num")) return new Response(null, { status: 200 });

  const ev = payload.event;
  const relevant =
    payload.type === "event_callback" &&
    ev &&
    !ev.bot_id &&
    !ev.subtype &&
    (ev.type === "app_mention" || (ev.type === "message" && ev.channel_type === "im"));

  if (relevant && ev.text) {
    const text = cleanMention(ev.text);
    const threadTs = ev.thread_ts ?? ev.ts;
    // Slack wants a 200 within 3 seconds: reply after the response is sent.
    after(async () => {
      try {
        if (!text) return;
        const db = await getDb();
        const r = await handle(db, ollamaEmbedder, {
          text,
          source: "slack",
          userRef: ev.user,
          slack: { channel: ev.channel, ts: threadTs },
        });
        await postSlackMessage(slackBotToken, ev.channel, r.reply, threadTs);
      } catch (err) {
        console.error("slack event failed", err);
      }
    });
  }
  return new Response(null, { status: 200 });
}
