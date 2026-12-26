import { getDb } from "@/lib/db";
import { listFaqs } from "@/lib/faqs";
import { adminDenied } from "@/lib/http";

export async function GET(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;
  return Response.json({ faqs: await listFaqs(await getDb()) });
}
