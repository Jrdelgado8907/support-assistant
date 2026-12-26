import crypto from "node:crypto";

/** https://api.slack.com/authentication/verifying-requests-from-slack */
export function verifySlackSignature(args: {
  signingSecret: string;
  timestamp: string | null;
  signature: string | null;
  body: string;
  nowSeconds?: number;
}): boolean {
  const { signingSecret, timestamp, signature, body } = args;
  if (!timestamp || !signature || !/^\d+$/.test(timestamp)) return false;
  const now = args.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestamp)) > 60 * 5) return false; // replay protection
  const expected =
    "v0=" + crypto.createHmac("sha256", signingSecret).update(`v0:${timestamp}:${body}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** "<@U123ABC> how do I pay?" -> "how do I pay?" */
export function cleanMention(text: string): string {
  return text.replace(/<@[A-Z0-9]+>/g, "").replace(/\s+/g, " ").trim();
}

export async function postSlackMessage(token: string, channel: string, text: string, threadTs?: string) {
  const res = await fetch("https://slack.com/api/chat.postMessage", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8", authorization: `Bearer ${token}` },
    body: JSON.stringify({ channel, text, thread_ts: threadTs }),
  });
  const json = (await res.json()) as { ok: boolean; error?: string };
  if (!json.ok) throw new Error(`Slack chat.postMessage failed: ${json.error}`);
}
