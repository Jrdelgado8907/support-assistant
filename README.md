# Support assistant

Answers support questions with **answers a person approved**, and turns everything else into **tickets**.
Works in a web chat and in Slack, in Spanish and English. Runs free on a laptop: local embeddings with
Ollama, Postgres + pgvector (PGlite locally, Supabase in production).

![chat](docs/chat.png)

## Why it's built this way

Most support questions repeat. A generative model can answer them, but it can also invent a price, a policy
or a date. Here the model never writes the answer:

1. Each FAQ has one approved answer (ES + EN) and several ways people ask it.
2. A small embedding model (`bge-m3`, multilingual, runs on CPU) turns the question into a vector.
3. Postgres + pgvector finds the closest phrasing by cosine similarity.
4. Above the threshold → the approved answer. Below it → a ticket for the team.
5. Someone reporting a problem ("I paid and can't see my plan") always gets a ticket, plus the closest FAQ as a tip.
6. Closing a ticket can **teach** the assistant: add the question to an FAQ, or create a new FAQ from it.

The worst failure is a confident wrong answer, so the eval counts those separately from unnecessary tickets.

```
 Slack / web ─► /api/ask, /api/slack/events ─► decide()
                                               │
                    Ollama bge-m3 (embedding) ─┤
                                               ▼
                        Postgres + pgvector: faqs, faq_phrasings, tickets, interactions
                                               │
            answer (approved text)  ◄──────────┴──────────►  ticket ─► /tickets panel ─► reply + teach
```

## Results (demo data, `npm run eval`)

| Threshold | Accuracy | Wrong answers |
|-----------|----------|---------------|
| 0.650     | 97.4 %   | 1             |
| **0.725** | **92.3 %** | **0**       |
| 0.800     | 76.9 %   | 0             |

39 cases: paraphrases in both languages, out-of-scope questions, problem reports and greetings.
Default threshold 0.72: the three misses become tickets, never wrong answers. 39 questions take ~2 s on CPU.

## Run it

```bash
ollama pull bge-m3
npm install
npm run seed            # loads data/demo/faq.json into ./.pgdata
npm run dev             # http://localhost:3000  ·  panel at /tickets
```

| Command | What it does |
|---------|--------------|
| `npm test` | Unit tests (no Ollama needed: deterministic fake embedder, in-memory Postgres) |
| `npm run eval` | Accuracy + threshold sweep on `evals/cases.json`, fresh in-memory database |
| `npm run seed -- file.json` | Load or update FAQs (stop `npm run dev` first when using PGlite) |
| `npm run typecheck` | TypeScript |

## Slack

1. Create a Slack app, scopes `app_mentions:read`, `im:history`, `chat:write`.
2. Event Subscriptions → Request URL `https://<host>/api/slack/events`, events `app_mention` and `message.im`.
3. Set `SLACK_SIGNING_SECRET` and `SLACK_BOT_TOKEN`.

Every request is checked with Slack's HMAC signature and a 5-minute replay window. The reply is posted in the
same thread after the 200 response (`after()`), so Slack's 3-second limit is never hit and retries are ignored.
When a ticket that came from Slack is closed with a reply, the reply goes back to that thread.

## Supabase

Set `DATABASE_URL` to the project's connection string. The same migration (`db/migrations`) runs on startup.
Row Level Security is on with no policies, so the public anon key reads nothing; only the server, through
`DATABASE_URL`, touches the data.

## Stack

Next.js 16 (App Router, route handlers) · TypeScript · Postgres + pgvector (PGlite / Supabase) ·
Ollama `bge-m3` embeddings · Slack Events API · Vitest.

## Next

- Optional LLM step (Claude API or a local model) only to classify messages and summarize tickets, never to write answers.
- MCP server so a coding agent can read and close tickets.
- Evals built from real `interactions`.

---

**ES** · Asistente de soporte: responde por significado con respuestas aprobadas por una persona y convierte
lo demás en tickets. Web y Slack, español e inglés, gratis en local con Ollama + Postgres/pgvector.

## License

MIT, see [LICENSE](LICENSE).
