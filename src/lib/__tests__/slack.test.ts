import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { cleanMention, verifySlackSignature } from "../slack";

const secret = "test-secret";
const body = '{"type":"event_callback"}';
const now = 1_800_000_000;
const sign = (ts: number, b = body) =>
  "v0=" + crypto.createHmac("sha256", secret).update(`v0:${ts}:${b}`).digest("hex");

describe("verifySlackSignature", () => {
  it("accepts a valid signature", () => {
    expect(verifySlackSignature({ signingSecret: secret, timestamp: String(now), signature: sign(now), body, nowSeconds: now })).toBe(true);
  });

  it("rejects a tampered body", () => {
    expect(
      verifySlackSignature({ signingSecret: secret, timestamp: String(now), signature: sign(now), body: body + " ", nowSeconds: now }),
    ).toBe(false);
  });

  it("rejects old requests (replay)", () => {
    const old = now - 600;
    expect(verifySlackSignature({ signingSecret: secret, timestamp: String(old), signature: sign(old), body, nowSeconds: now })).toBe(false);
  });

  it("rejects missing headers", () => {
    expect(verifySlackSignature({ signingSecret: secret, timestamp: null, signature: null, body })).toBe(false);
  });
});

describe("cleanMention", () => {
  it("removes the app mention", () => {
    expect(cleanMention("<@U01ABC> ¿a qué hora es la clase?")).toBe("¿a qué hora es la clase?");
  });
});
