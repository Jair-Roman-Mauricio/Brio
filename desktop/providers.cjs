const fs = require("node:fs");
const path = require("node:path");
const { safeStorage } = require("electron");
const presets = {
  OpenAI: [
    "https://api.openai.com/v1",
    "gpt-4.1-mini",
    "gpt-4.1",
    "gpt-4.1-nano",
    "gpt-5-mini",
  ],
  DeepSeek: ["https://api.deepseek.com", "deepseek-flash", "deepseek-v4-pro"],
  Gemini: [
    "https://generativelanguage.googleapis.com/v1beta/openai",
    "gemini-helium",
    "gemini-4-hydrogen",
    "gemini-4-neon",
    "gemini-3.8-flash",
  ],
  Anthropic: [
    "https://api.anthropic.com/v1",
    "claude-sonnet-4-6",
    "claude-sonnet-5-5",
    "claude-haiku-5-5",
    "claude-opus-5-5",
  ],
  OpenRouter: [
    "https://openrouter.ai/api/v1",
    "openai/gpt-4.1-mini",
    "openai/gpt-4.1",
    "anthropic/claude-sonnet-4.6",
    "openai/gpt-oss-120b",
  ],
  Groq: [
    "https://api.groq.com/openai/v1",
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
  ],
  Mistral: [
    "https://api.mistral.ai/v1",
    "mistral-small-latest",
    "mistral-large-latest",
    "codestral-latest",
  ],
  "Compatible con OpenAI": ["", ""],
};

function createProviders({ dir, atomic, tasks }) {
  let cfg = null;
  try {
    cfg = JSON.parse(
      safeStorage.decryptString(fs.readFileSync(path.join(dir, "ai.bin"))),
    );
  } catch {}
  if (!cfg?.key || !Object.hasOwn(presets, cfg.provider)) cfg = null;
  function status() {
    const { key, ...settings } = cfg || {};
    return { presets, settings: cfg ? settings : null };
  }
  function connection({ provider, base, key }) {
    if (!Object.hasOwn(presets, provider)) throw Error("Elige un proveedor.");
    let url;
    try {
      url = new URL(presets[provider][0] || base);
    } catch {
      throw Error("Indica una URL base válida.");
    }
    if (
      url.search ||
      url.hash ||
      url.username ||
      url.password ||
      !(
        url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
      )
    )
      throw Error("Usa HTTPS o una dirección local sin parámetros.");
    const endpoint = url.href.replace(/\/+$/, "");
    const token =
      key.trim() ||
      (cfg?.provider === provider && cfg.base === endpoint ? cfg.key : "");
    if (!token) throw Error("Ingresa la clave para consultar al proveedor.");
    return { base: endpoint, key: token };
  }
  async function models(args) {
    const { provider } = args;
    const { base, key } = connection(args);
    const headers =
      provider === "Anthropic"
        ? { "x-api-key": key, "anthropic-version": "2023-06-01" }
        : key
          ? { Authorization: "Bearer " + key }
          : {};
    const target =
      provider === "Gemini"
        ? "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000"
        : base + "/models" + (provider === "Anthropic" ? "?limit=1000" : "");
    if (provider === "Gemini") {
      delete headers.Authorization;
      headers["x-goog-api-key"] = key;
    }
    const res = await fetch(target, {
      cache: "no-store",
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    }).catch(() => {
      throw Error(
        "No se pudo consultar la lista. Revisa tu conexión o el servidor.",
      );
    });
    if (!res.ok)
      throw Error(
        [401, 403].includes(res.status)
          ? "Revisa la clave y sus permisos."
          : "El proveedor no pudo listar los modelos. Puedes usar un identificador manual.",
      );
    const payload = await res.json().catch(() => null);
    const entries = payload?.data ?? payload?.models;
    if (!Array.isArray(entries))
      throw Error("El proveedor no devolvió un catálogo válido.");
    return catalog(entries, provider);
  }
  function modelDate(row) {
    for (const value of [
      row.release_date,
      row.releaseDate,
      row.published_at,
      row.created_at,
      row.createdAt,
      row.created,
      row.modified_at,
    ]) {
      if (!value) continue;
      const n = Number(value);
      const time = Number.isFinite(n)
        ? n < 1e11
          ? n * 1000
          : n
        : Date.parse(value);
      if (time > 0 && Number.isFinite(time)) return time;
    }
    return 0;
  }
  function catalog(entries, provider) {
    const unique = new Map();
    for (const row of entries) {
      let id = row?.id || row?.name;
      if (typeof id !== "string") continue;
      id = id.trim();
      if (provider === "Gemini") id = id.replace(/^models\//, "");
      const outputs =
        row.output_modalities ?? row.architecture?.output_modalities;
      if (
        !id ||
        id.length > 150 ||
        (row.supportedGenerationMethods &&
          !row.supportedGenerationMethods.includes("generateContent")) ||
        row.capabilities?.completion_chat === false ||
        (outputs && !outputs.includes("text")) ||
        /embedding|moderation|whisper|dall-e|(?:^|[-/])(tts|realtime|transcribe|image|audio|rerank|video)(?:-|$)/i.test(
          id,
        )
      )
        continue;
      const time = modelDate(row);
      const label = row.display_name || row.displayName || row.name;
      const name =
        typeof label === "string" &&
        label.length <= 150 &&
        label !== "models/" + id
          ? label
          : id;
      if (!unique.has(id) || unique.get(id).time < time)
        unique.set(id, { id, name, time });
    }
    // El orden estable conserva la respuesta del proveedor para fechas iguales o ausentes.
    const rows = [...unique.values()].sort((a, b) => b.time - a.time);
    return {
      items: rows.slice(0, 5),
      total: rows.length,
      dated: rows.filter((row) => row.time).length,
      checked: Date.now(),
    };
  }
  function configure({ provider, base, model, key, remember }) {
    const access = connection({ provider, base, key });
    if (!model.trim() || model.length > 150) throw Error("Indica el modelo.");
    let next = {
      provider,
      model: model.trim(),
      ...access,
      remember: !!remember,
    };

    if (remember) {
      if (
        !safeStorage.isEncryptionAvailable() ||
        (process.platform === "linux" &&
          safeStorage.getSelectedStorageBackend() === "basic_text")
      )
        throw Error(
          "El almacenamiento seguro no está disponible. Usa la clave solo para esta sesión.",
        );
      atomic("ai.bin", safeStorage.encryptString(JSON.stringify(next)));
    } else fs.rmSync(path.join(dir, "ai.bin"), { force: true });
    cfg = next;
    return status();
  }
  async function ask({ system, input }) {
    if (!cfg) throw Error("Conecta un proveedor en Ajustes.");
    if (tasks.active) throw Error("Ya hay una consulta activa.");
    if (
      typeof input !== "string" ||
      typeof system !== "string" ||
      input.length > 150000 ||
      system.length > 8000
    )
      throw Error("El contenido es demasiado extenso. Divide el material.");
    const { provider, model, key, base } = cfg,
      claude = provider === "Anthropic";
    const headers = { "Content-Type": "application/json" };
    let body = { model, messages: [{ role: "user", content: input }] };
    if (claude) {
      Object.assign(headers, {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      });
      Object.assign(body, { max_tokens: 6000, system });
    } else {
      if (key) headers.Authorization = "Bearer " + key;
      body.messages.unshift({ role: "system", content: system });
    }
    tasks.active = new AbortController();
    try {
      const res = await fetch(
        base + (claude ? "/messages" : "/chat/completions"),
        {
          method: "POST",
          headers,
          body: JSON.stringify(body),
          redirect: "error",
          signal: AbortSignal.any([
            tasks.active.signal,
            AbortSignal.timeout(120000),
          ]),
        },
      );
      if (!res.ok)
        throw Error(
          {
            400: "Revisa el modelo o reduce el material.",
            401: "La clave no fue aceptada.",
            402: "Saldo insuficiente en la cuenta del proveedor.",
            403: "Faltan permisos para ese modelo.",
            404: "Revisa el modelo y la URL del proveedor.",
            429: "Límite de uso o saldo insuficiente.",
          }[res.status] || "El proveedor devolvió un error " + res.status + ".",
        );
      let obj = await res.json();
      let raw = claude
        ? obj.content?.find((x) => x.type === "text")?.text
        : obj.choices?.[0]?.message?.content;
      if (typeof raw !== "string" || !raw.includes("{"))
        throw Error(
          "El modelo no devolvió JSON. Cambia de modelo o reintenta.",
        );
      return JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    } catch (e) {
      if (e.name === "AbortError") throw Error("Consulta cancelada.");
      if (e.name === "TimeoutError")
        throw Error("La solicitud tardó más de dos minutos.");
      if (e instanceof TypeError)
        throw Error("No se pudo conectar. Revisa la red o el servidor local.");
      if (e instanceof SyntaxError)
        throw Error("Respuesta incompleta. Reduce la cantidad de preguntas.");
      throw e;
    } finally {
      tasks.active = null;
    }
  }
  return {
    status,
    configure,
    models,
    remove: () => {
      fs.rmSync(path.join(dir, "ai.bin"), { force: true });
      cfg = null;
      return status();
    },
    ask,
  };
}
module.exports = { createProviders };
