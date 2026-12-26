export type Lang = "es" | "en";

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const ES_WORDS = new Set(
  "que como el la los las de del para por mi mis no puedo quiero es un una hola gracias donde cuando cual cuanto tengo hay se me esta estoy pague clase clases plan".split(" "),
);
const EN_WORDS = new Set(
  "the how what is my i can do does to a for you hello hi thanks where when which much have there it am paid class classes plan".split(" "),
);

/** Cheap ES/EN guess: accents and common words. Ties go to Spanish. */
export function detectLang(text: string): Lang {
  let es = (text.match(/[áéíóúñ¿¡]/gi) ?? []).length * 2;
  let en = 0;
  for (const w of normalize(text).split(/[^a-z']+/)) {
    if (ES_WORDS.has(w)) es++;
    if (EN_WORDS.has(w)) en++;
  }
  return en > es ? "en" : "es";
}

const GREETING = /^(hola|buenas|buenos dias|buenas (tardes|noches)|hello|hi|hey|good (morning|afternoon|evening))[\s!.,]*$/;

export function isGreeting(text: string): boolean {
  return GREETING.test(normalize(text));
}

// Someone reporting that something is broken gets a ticket even if an FAQ matches.
const PROBLEM_PATTERNS: RegExp[] = [
  /\bno (me )?(funciona|abre|carga|deja|llega|llego|aparece|sirve|reproduce|suena)\b/,
  /\bno puedo (entrar|acceder|ver|pagar|iniciar|abrir|descargar|escuchar)\b/,
  /\b(da|sale|aparece|me sale|tengo un) error\b/,
  /\b(falla|fallo|se cae|se cuelga|se traba|se congela|se queda en blanco)\b/,
  /\bpague (y|pero) no\b/,
  /\b(me cobraron|cobro (doble|duplicado)|cobraron dos veces)\b/,
  /\b(doesn'?t|does not|won'?t|isn'?t|is not|not) (work|working|load|loading|open|opening|play|playing)\b/,
  /\b(can'?t|cannot|can not|unable to) (log ?in|access|sign in|see|open|pay|download|hear)\b/,
  /\b(an error|error message|getting an error|broken|crash(es|ed|ing)?)\b/,
  /\b(charged twice|double charged|paid but)\b/,
];

export function isProblemReport(text: string): boolean {
  const t = normalize(text);
  return PROBLEM_PATTERNS.some((p) => p.test(t));
}
