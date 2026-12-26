import type { Db } from "./db";
import type { Lang } from "./intent";

export type TicketStatus = "open" | "in_progress" | "closed";
export type TicketSource = "web" | "slack" | "api";

export interface Ticket {
  id: number;
  created_at: string;
  updated_at: string;
  source: TicketSource;
  user_ref: string | null;
  lang: Lang;
  kind: "question" | "problem";
  message: string;
  title: string;
  status: TicketStatus;
  suggested_faq_id: string | null;
  score: number | null;
  resolution: string | null;
  slack_channel: string | null;
  slack_ts: string | null;
}

export interface NewTicket {
  source: TicketSource;
  userRef?: string;
  lang: Lang;
  kind: "question" | "problem";
  message: string;
  suggestedFaqId?: string;
  score?: number;
  slackChannel?: string;
  slackTs?: string;
}

export function titleFrom(message: string): string {
  const line = message.split("\n").find((l) => l.trim()) ?? message;
  const t = line.trim().replace(/\s+/g, " ");
  return t.length > 80 ? `${t.slice(0, 77)}...` : t;
}

export async function createTicket(db: Db, t: NewTicket): Promise<number> {
  const [row] = await db.query<{ id: number }>(
    `insert into tickets (source, user_ref, lang, kind, message, title, suggested_faq_id, score, slack_channel, slack_ts)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`,
    [
      t.source,
      t.userRef ?? null,
      t.lang,
      t.kind,
      t.message,
      titleFrom(t.message),
      t.suggestedFaqId ?? null,
      t.score ?? null,
      t.slackChannel ?? null,
      t.slackTs ?? null,
    ],
  );
  return Number(row.id);
}

export async function listTickets(db: Db, status?: TicketStatus): Promise<Ticket[]> {
  const rows = status
    ? await db.query<Ticket>("select * from tickets where status = $1 order by created_at desc limit 200", [status])
    : await db.query<Ticket>("select * from tickets order by created_at desc limit 200");
  return rows.map((r) => ({ ...r, id: Number(r.id) }));
}

export async function getTicket(db: Db, id: number): Promise<Ticket | null> {
  const [row] = await db.query<Ticket>("select * from tickets where id = $1", [id]);
  return row ? { ...row, id: Number(row.id) } : null;
}

export async function updateTicket(
  db: Db,
  id: number,
  patch: { status?: TicketStatus; resolution?: string },
): Promise<Ticket | null> {
  const [row] = await db.query<Ticket>(
    `update tickets set status = coalesce($2, status), resolution = coalesce($3, resolution), updated_at = now()
     where id = $1 returning *`,
    [id, patch.status ?? null, patch.resolution ?? null],
  );
  return row ? { ...row, id: Number(row.id) } : null;
}
