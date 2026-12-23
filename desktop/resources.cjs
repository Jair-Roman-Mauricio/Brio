const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { pipeline } = require("node:stream/promises");
const { Transform } = require("node:stream");

const ocrBase =
  "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/87416418657359cb625c412a48b6e1d6d41c29bd/";
const os = require("node:os");
const voiceBase =
  "https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/";
const manifest = {
  ocr: [
    {
      file: "spa.traineddata",
      bytes: 2294433,
      sha: "6f2e04d02774a18f01bed44b1111f2cd7f3ba7ac9dc4373cd3f898a40ea6b464",
      base: ocrBase,
    },
    {
      file: "eng.traineddata",
      bytes: 4113088,
      sha: "7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2",
      base: ocrBase,
    },
  ],
  voice: [
    {
      file: "ggml-small-q5_1.bin",
      bytes: 190085487,
      sha: "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb",
      base: voiceBase,
    },
  ],
  turbo: [
    {
      file: "ggml-large-v3-turbo-q5_0.bin",
      bytes: 574041195,
      sha: "394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2",
      base: voiceBase,
    },
  ],
};
const platformName = (platform) =>
  ({ darwin: "macOS", win32: "Windows", linux: "Linux" })[platform] || platform;

function createResources({
  dir,
  bundle,
  notify = () => {},
  fetchFile = fetch,
  platform = process.platform,
  arch = process.arch,
}) {
  const root = path.join(dir, "models");
  const vision =
    platform === "darwin" && fs.existsSync(path.join(bundle, "recognize"));
  const verified = new Map();
  let job = null;
  async function valid(folder, entry) {
    const name = path.join(folder, entry.file);
    const stat = await fs.promises.stat(name).catch(() => null);
    if (stat?.size !== entry.bytes) return false;
    if (verified.get(name) === stat.mtimeMs) return true;
    const hash = createHash("sha256");
    for await (const chunk of fs.createReadStream(name)) hash.update(chunk);
    if (hash.digest("hex") !== entry.sha) return false;
    verified.set(name, stat.mtimeMs);
    return true;
  }
  async function locate(id) {
    if (!Object.hasOwn(manifest, id)) throw Error("Recurso desconocido.");
    if (id === "ocr" && vision) return bundle;
    for (const folder of [bundle, root]) {
      if (
        (
          await Promise.all(manifest[id].map((entry) => valid(folder, entry)))
        ).every(Boolean)
      )
        return folder;
    }
    return null;
  }
  async function requireResource(id) {
    const folder = await locate(id);
    if (!folder)
      throw Error(
        "Abre Descargas y prepara " +
          (id === "ocr" ? "Lectura de imágenes" : "el modelo de voz") +
          ".",
      );
    return id === "ocr" ? folder : path.join(folder, manifest[id][0].file);
  }
  async function status() {
    const items = await Promise.all(
      Object.keys(manifest).map(async (id) => ({
        id,
        ready: !!(await locate(id)),
        bytes: manifest[id].reduce((sum, f) => sum + f.bytes, 0),
      })),
    );
    return {
      os: platformName(platform),
      arch,
      ramGiB: Math.round(os.totalmem() / 2 ** 30),
      cores: os.availableParallelism(),
      vision,
      items,
      active: job?.progress || null,
    };
  }
  async function install(id) {
    if (job) throw Error("Ya hay una descarga en curso.");
    if (!Object.hasOwn(manifest, id)) throw Error("Recurso desconocido.");
    const controller = new AbortController();
    const progress = {
      id,
      loaded: 0,
      total: manifest[id].reduce((s, f) => s + f.bytes, 0),
    };
    job = { controller, progress };
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(1800000),
    ]);
    let last = 0;
    try {
      if (await locate(id)) return;
      await fs.promises.mkdir(root, { recursive: true });
      const space = await fs.promises.statfs(root);
      if (space.bavail * space.bsize < progress.total)
        throw Error("No hay espacio suficiente.");
      for (const file of manifest[id]) {
        if (await valid(root, file)) {
          progress.loaded += file.bytes;
          continue;
        }
        const dest = path.join(root, file.file);
        const temp = dest + ".part";
        try {
          const res = await fetchFile(file.base + file.file, {
            signal,
            credentials: "omit",
          });
          if (!res.ok || !res.body)
            throw Error("No se pudo descargar el archivo. Revisa la conexión.");
          const hash = createHash("sha256");
          let bytes = 0;
          const meter = new Transform({
            transform(chunk, _, cb) {
              bytes += chunk.length;
              if (bytes > file.bytes)
                return cb(Error("Tamaño de archivo inesperado."));
              hash.update(chunk);
              progress.loaded += chunk.length;
              if (
                Date.now() - last > 120 ||
                progress.loaded === progress.total
              ) {
                last = Date.now();
                notify({ ...progress });
              }
              cb(null, chunk);
            },
          });
          await pipeline(
            res.body,
            meter,
            fs.createWriteStream(temp, { mode: 0o600 }),
            { signal },
          );
          if (bytes !== file.bytes || hash.digest("hex") !== file.sha)
            throw Error("Falló la verificación. Vuelve a descargar.");
          signal.throwIfAborted();
          await fs.promises.rename(temp, dest);
        } finally {
          await fs.promises.rm(temp, { force: true });
        }
      }
    } catch (e) {
      if (controller.signal.aborted) throw Error("Descarga cancelada.");
      if (signal.aborted || e instanceof TypeError)
        throw Error("No se pudo conectar. Revisa la red y vuelve a intentar.");
      throw e;
    } finally {
      job = null;
      notify(null);
    }
  }
  return {
    status,
    install,
    cancel: () => job?.controller.abort(),
    requireResource,
    vision,
  };
}
module.exports = { createResources, platformName };
