"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { t } from "@/lib/i18n";
import type { Lang } from "@/lib/intent";
import type { FaqRow } from "@/lib/faqs";
import type { Ticket, TicketStatus } from "@/lib/tickets";
import { LangToggle } from "../LangToggle";

type Filter = TicketStatus | "all";

// The admin token lives in localStorage; read it without a setState-in-effect.
const TOKEN_KEY = "adminToken";
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener("admin-token", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("admin-token", cb);
  };
};
function saveToken(v: string) {
  localStorage.setItem(TOKEN_KEY, v);
  window.dispatchEvent(new Event("admin-token"));
}

export default function TicketsPage() {
  const [lang, setLang] = useState<Lang>("es");
  const token = useSyncExternalStore(subscribe, () => localStorage.getItem(TOKEN_KEY) ?? "", () => "");
  const [filter, setFilter] = useState<Filter>("open");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [faqs, setFaqs] = useState<FaqRow[]>([]);
  const [error, setError] = useState("");

  const api = useCallback(
    async (url: string, init?: RequestInit) => {
      const res = await fetch(url, {
        ...init,
        headers: { "content-type": "application/json", "x-admin-token": token, ...init?.headers },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? res.statusText);
      return json;
    },
    [token],
  );

  const [reload, setReload] = useState(0);
  const load = useCallback(() => setReload((n) => n + 1), []);

  useEffect(() => {
    let alive = true;
    const q = filter === "all" ? "" : `?status=${filter}`;
    Promise.all([api(`/api/tickets${q}`), api("/api/faqs")])
      .then(([tk, fq]) => {
        if (!alive) return;
        setError("");
        setTickets(tk.tickets);
        setFaqs(fq.faqs);
      })
      .catch((e) => alive && setError(String(e instanceof Error ? e.message : e)));
    return () => {
      alive = false;
    };
  }, [api, filter, reload]);

  return (
    <section className="card">
      <div className="row between">
        <h1>{t(lang, "ticketsTitle")}</h1>
        <LangToggle lang={lang} onChange={setLang} />
      </div>
      <div className="row wrap">
        <input
          type="password"
          value={token}
          placeholder={t(lang, "token")}
          aria-label={t(lang, "token")}
          onChange={(e) => saveToken(e.target.value)}
          style={{ maxWidth: 260 }}
        />
        {(["open", "in_progress", "closed", "all"] as const).map((f) => (
          <button key={f} type="button" className={f === filter ? "chip on" : "chip"} onClick={() => setFilter(f)}>
            {t(lang, f)}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {!error && tickets.length === 0 && <p className="muted">{t(lang, "empty")}</p>}
      {tickets.map((tk) => (
        <TicketCard key={tk.id} ticket={tk} faqs={faqs} lang={lang} api={api} onSaved={load} />
      ))}
    </section>
  );
}

function TicketCard(props: {
  ticket: Ticket;
  faqs: FaqRow[];
  lang: Lang;
  api: (url: string, init?: RequestInit) => Promise<unknown>;
  onSaved: () => void;
}) {
  const { ticket: tk, faqs, lang, api, onSaved } = props;
  const [reply, setReply] = useState(tk.resolution ?? "");
  const [faqId, setFaqId] = useState("");
  const [newId, setNewId] = useState("");
  const [es, setEs] = useState("");
  const [en, setEn] = useState("");
  const [msg, setMsg] = useState("");

  async function patch(body: object) {
    try {
      setMsg("");
      await api(`/api/tickets/${tk.id}`, { method: "PATCH", body: JSON.stringify(body) });
      setMsg(t(lang, "saved"));
      onSaved();
    } catch (e) {
      setMsg(String(e instanceof Error ? e.message : e));
    }
  }

  function save() {
    const learn = faqId
      ? { faqId }
      : newId.trim()
        ? { newFaq: { id: newId.trim(), answer_es: es, answer_en: en } }
        : undefined;
    patch({ status: "closed", resolution: reply || undefined, learn });
  }

  return (
    <article className={`ticket ${tk.kind}`}>
      <div className="row between wrap">
        <strong>
          #{tk.id} · {t(lang, tk.kind)} · {tk.source} · {tk.lang.toUpperCase()}
        </strong>
        <span className="muted">{new Date(tk.created_at).toLocaleString()}</span>
      </div>
      <p className="message">{tk.message}</p>
      {tk.suggested_faq_id && (
        <p className="muted">
          {t(lang, "suggested")}: {tk.suggested_faq_id} ({Number(tk.score).toFixed(2)})
        </p>
      )}
      {tk.status === "closed" ? (
        <div className="row between wrap">
          <span className="muted">{tk.resolution}</span>
          <button type="button" className="chip" onClick={() => patch({ status: "open" })}>
            {t(lang, "reopen")}
          </button>
        </div>
      ) : (
        <div className="form">
          <label>
            {t(lang, "reply")}
            <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={2} />
          </label>
          <div className="row wrap">
            <label className="inline">
              {t(lang, "teachExisting")}
              <select value={faqId} onChange={(e) => setFaqId(e.target.value)}>
                <option value="">{t(lang, "none")}</option>
                {faqs.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.id}
                  </option>
                ))}
              </select>
            </label>
            <label className="inline">
              {t(lang, "teachNew")}
              <input value={newId} disabled={!!faqId} onChange={(e) => setNewId(e.target.value)} placeholder="my-new-faq" />
            </label>
          </div>
          {newId && !faqId && (
            <div className="row wrap">
              <textarea placeholder={t(lang, "answerEs")} value={es} onChange={(e) => setEs(e.target.value)} rows={2} />
              <textarea placeholder={t(lang, "answerEn")} value={en} onChange={(e) => setEn(e.target.value)} rows={2} />
            </div>
          )}
          <div className="row">
            {tk.status === "open" && (
              <button type="button" className="chip" onClick={() => patch({ status: "in_progress" })}>
                {t(lang, "start")}
              </button>
            )}
            <button type="button" onClick={save}>
              {t(lang, "save")}
            </button>
            {msg && <span className="muted">{msg}</span>}
          </div>
        </div>
      )}
    </article>
  );
}
