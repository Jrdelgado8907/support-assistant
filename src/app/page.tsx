"use client";
import { useRef, useState, type FormEvent } from "react";
import { t } from "@/lib/i18n";
import type { Lang } from "@/lib/intent";
import { LangToggle } from "./LangToggle";

interface Msg {
  from: "me" | "them";
  text: string;
  kind?: string;
}

export default function Chat() {
  const [lang, setLang] = useState<Lang>("es");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  async function send(e: FormEvent) {
    e.preventDefault();
    const q = text.trim();
    if (!q || busy) return;
    setText("");
    setBusy(true);
    setMsgs((m) => [...m, { from: "me", text: q }]);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: q }),
      });
      const json = await res.json();
      setMsgs((m) => [...m, { from: "them", text: res.ok ? json.reply : t(lang, "unavailable"), kind: json.type }]);
    } catch {
      setMsgs((m) => [...m, { from: "them", text: t(lang, "unavailable") }]);
    } finally {
      setBusy(false);
      setTimeout(() => end.current?.scrollIntoView({ behavior: "smooth" }), 0);
    }
  }

  return (
    <section className="card chat">
      <div className="row between">
        <h1>{t(lang, "chatTitle")}</h1>
        <LangToggle lang={lang} onChange={setLang} />
      </div>
      <p className="muted">{t(lang, "chatHint")}</p>
      <div className="log" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={`bubble ${m.from} ${m.kind ?? ""}`}>
            {m.text}
          </div>
        ))}
        {busy && <div className="bubble them muted">{t(lang, "thinking")}</div>}
        <div ref={end} />
      </div>
      <form onSubmit={send} className="row">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t(lang, "placeholder")}
          maxLength={1000}
          aria-label={t(lang, "placeholder")}
        />
        <button disabled={busy || !text.trim()}>{t(lang, "send")}</button>
      </form>
    </section>
  );
}
