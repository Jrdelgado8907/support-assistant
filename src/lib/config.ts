// Read lazily so tests and scripts can set process.env before use.
export function cfg() {
  const env = process.env;
  return {
    ollamaUrl: env.OLLAMA_URL ?? "http://127.0.0.1:11434",
    embedModel: env.EMBED_MODEL ?? "bge-m3",
    embedDim: 1024,
    // CPU by default: keeps the GPU free for other work on the same machine.
    embedUseGpu: env.EMBED_USE_GPU === "1",
    matchThreshold: Number(env.MATCH_THRESHOLD ?? 0.72),
    databaseUrl: env.DATABASE_URL,
    pgliteDir: env.PGLITE_DIR ?? ".pgdata",
    slackSigningSecret: env.SLACK_SIGNING_SECRET,
    slackBotToken: env.SLACK_BOT_TOKEN,
    adminToken: env.ADMIN_TOKEN,
    isProduction: env.NODE_ENV === "production",
  };
}
