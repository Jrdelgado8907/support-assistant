import { describe, expect, it } from "vitest";
import { detectLang, isGreeting, isProblemReport } from "../intent";

describe("detectLang", () => {
  it.each([
    ["¿Cómo compro un plan?", "es"],
    ["no puedo entrar a la clase", "es"],
    ["How do I buy a plan?", "en"],
    ["I can't log in", "en"],
  ])("%s -> %s", (text, lang) => expect(detectLang(text)).toBe(lang));
});

describe("isProblemReport", () => {
  it.each([
    "Pagué y no me aparece el plan",
    "la clase no carga",
    "me sale error al entrar",
    "Me cobraron dos veces",
    "The app crashes on start",
    "I can't access my account",
    "video doesn't play",
  ])("problem: %s", (t) => expect(isProblemReport(t)).toBe(true));

  it.each(["¿Cuál es la política de reembolso?", "How do I buy a plan?", "¿Hay clase hoy?"])(
    "not a problem: %s",
    (t) => expect(isProblemReport(t)).toBe(false),
  );
});

describe("isGreeting", () => {
  it("matches short greetings only", () => {
    expect(isGreeting("Buenos días!")).toBe(true);
    expect(isGreeting("hello")).toBe(true);
    expect(isGreeting("hola, ¿cómo compro un plan?")).toBe(false);
  });
});
