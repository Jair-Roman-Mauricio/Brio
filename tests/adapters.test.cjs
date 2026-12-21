const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { createProviders } = require("../desktop/providers.cjs");
const { createStorage } = require("../desktop/storage.cjs");
function harness(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "brio-contract-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const { atomic, library } = createStorage(dir);
  const tasks = {};
  const api = createProviders({ dir, atomic, tasks });
  const provider = "Compatible con OpenAI";
  api.configure({
    provider,
    key: "example-key",
    model: "demo",
    base: "https://example.invalid/v1",
    remember: false,
  });
  return { api, tasks, dir, library };
}
test("Contrato de generación para los ocho adaptadores sin red", async (t) => {
  const { api } = harness(t);
  const catalog = api.status().presets;
  assert.equal(Object.keys(catalog).length, 8);
  const mock = t.mock.method(globalThis, "fetch", async (url, opts) => {
    const body = JSON.parse(opts.body);
    assert(!opts.body.includes("example-key"));
    assert.equal(opts.redirect, "error");
    assert.equal(body.messages.at(-1).content, "material");
    if (url.endsWith("/messages")) {
      assert.equal(opts.headers["x-api-key"], "example-key");
      assert.equal(body.system, "system");
      return Response.json({
        content: [{ type: "text", text: '{"ok":true}' }],
      });
    }
    assert.equal(opts.headers.Authorization, "Bearer example-key");
    assert.equal(body.messages[0].role, "system");
    return Response.json({
      choices: [{ message: { content: 'json\n{"ok":true}\n' } }],
    });
  });
  for (const [provider, [url, model]] of Object.entries(catalog)) {
    const base = url || "https://example.invalid/v1";
    const publicData = api.configure({
      provider,
      key: "example-key",
      model: model || "demo",
      base,
      remember: false,
    });
    assert(!JSON.stringify(publicData).includes("example-key"));
    assert.deepEqual(await api.ask({ system: "system", input: "material" }), {
      ok: true,
    });
    assert.equal(
      mock.mock.calls.at(-1).arguments[0],
      base + (provider === "Anthropic" ? "/messages" : "/chat/completions"),
    );
  }
  assert.equal(api.remove().settings, null);
  await assert.rejects(api.ask({ system: "system", input: "x" }), /Conecta/);
});
test("Recuperación tras cancelación, límites y JSON truncado", async (t) => {
  const { api, tasks } = harness(t);
  const ask = () => api.ask({ system: "test", input: "demo" });
  const mock = t.mock.method(
    globalThis,
    "fetch",
    (_url, opts) =>
      new Promise((_, reject) =>
        opts.signal.addEventListener("abort", () => reject(opts.signal.reason)),
      ),
  );
  const pending = ask();
  await assert.rejects(ask(), /activa/);
  tasks.active.abort();
  await assert.rejects(pending, /cancelada/);
  assert.equal(tasks.active, null);
  for (const status of [400, 401, 402, 403, 404, 429, 500]) {
    mock.mock.mockImplementation(async () => new Response("", { status }));
    await assert.rejects(ask());
    assert.equal(tasks.active, null);
  }
  for (const content of ["", "sin datos", "{incompleto"]) {
    mock.mock.mockImplementation(async () =>
      Response.json({ choices: [{ message: { content } }] }),
    );
    await assert.rejects(ask(), /JSON|incompleta/);
    assert.equal(tasks.active, null);
  }
});
test("Persistencia y capturas en un directorio efímero", async (t) => {
  const { library, dir } = harness(t);
  const data = { decks: [] };
  assert.equal(library.load(), null);
  library.save(data);
  assert.deepEqual(library.load(), data);
  assert.throws(() => library.save({ decks: 42 }));
  assert.deepEqual(library.load(), data);
  const id = crypto.randomUUID(),
    frames = [{ url: "data:image/jpeg;base64,dGVzdA==" }];
  library.storeCaptures(id, frames);
  assert.deepEqual(await library.captures(id), frames);
  library.storeCaptures(id, null);
  await assert.rejects(library.captures(id));
  const file = path.join(dir, "library.json");
  for (const text of ["{", "null", '{"decks":{}}', '{"decks":[null]}']) {
    fs.writeFileSync(file, text);
    assert.throws(() => library.load());
    assert.equal(fs.readFileSync(file, "utf8"), text);
  }
});
