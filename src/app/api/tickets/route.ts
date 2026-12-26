import { getDb } from "@/lib/db";
import { adminDenied } from "@/lib/http";
import { listTickets, type TicketStatus } from "@/lib/tickets";

const STATUSES: TicketStatus[] = ["open", "in_progress", "closed"];

export async function GET(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;
  const s = new URL(req.url).searchParams.get("status");
  const status = STATUSES.includes(s as TicketStatus) ? (s as TicketStatus) : undefined;
  return Response.json({ tickets: await listTickets(await getDb(), status) });
}
