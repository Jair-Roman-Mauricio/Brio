const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { createResources, platformName } = require("../desktop/resources.cjs");
test("Nombres de plataforma", () => {
  assert.deepEqual(["darwin", "win32", "linux"].map(platformName), [
    "macOS",
    "Windows",
    "Linux",
  ]);
});
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "brio-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { dir, bundle: dir };
}
test("Rechaza destinos libres y descargas incompletas", async (t) => {
  const data = temp(t);
  const res = createResources({
    ...data,
    fetchFile: async () => new Response("bad"),
  });
  await assert.rejects(res.install("../invalid"), /desconocido/);
  await assert.rejects(res.install("voice"), /verificación/);
  assert.equal((await res.status()).items[1].ready, false);
  assert.deepEqual(fs.readdirSync(path.join(data.dir, "models")), []);
});
test("Cancelación, exclusión mutua y limpieza", async (t) => {
  const data = temp(t);
  const res = createResources({
    ...data,
    fetchFile: async (url, { signal }) => {
      signal.throwIfAborted();
      return new Response(new ReadableStream());
    },
  });
  const job = res.install("ocr");
  await assert.rejects(res.install("voice"), /curso/);
  res.cancel();
  await assert.rejects(job, /cancelada/);
  assert.equal((await res.status()).active, null);
});
test("Vision solo se ofrece cuando el binario está disponible en macOS", async (t) => {
  const data = temp(t);
  fs.writeFileSync(path.join(data.dir, "recognize"), "test");
  for (const platform of ["linux", "win32", "darwin"]) {
    const { items } = await createResources({ ...data, platform }).status();
    assert.equal(items[0].ready, platform === "darwin");
  }
});
