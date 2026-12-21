const { execFile } = require("node:child_process");
const fs = require("node:fs/promises"),
  { existsSync } = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { promisify } = require("node:util");
const run = promisify(execFile);
const bin = (name) =>
  name === "ffmpeg"
    ? require("@ffmpeg-installer/ffmpeg").path
    : require("@ffprobe-installer/ffprobe").path;
const ts = (t) => new Date(Math.floor(t) * 1000).toISOString().slice(11, 19);
const tools = [
  "-protocol_whitelist",
  "file,pipe",
  "-format_whitelist",
  "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,mp3,wav,flac,ogg,aac,aiff,mpeg,mpegts,asf,amr,caf",
];
async function extract(resources, file, signal, report) {
  const scan = file instanceof Uint8Array;
  if (
    scan &&
    (file.length > 12 * 1024 * 1024 || file[0] !== 255 || file[1] !== 216)
  )
    throw Error("Página no válida.");
  if (
    !scan &&
    (typeof file !== "string" ||
      !path.isAbsolute(file) ||
      !(await fs.stat(file)).isFile())
  )
    throw Error("Elige un archivo local.");
  const ext = scan ? "jpg" : path.extname(file).slice(1).toLowerCase();
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "brio-"));
  const temp = (n) => path.join(tmp, n);
  const tool = async (cmd, args, msg, timeout = 120000) => {
    try {
      signal.throwIfAborted();
      return (
        await run(cmd, args, {
          signal,
          timeout,
          maxBuffer: 16 * 1024 * 1024,
          cwd: tmp,
        })
      ).stdout;
    } catch (e) {
      if (signal.aborted) throw Error("Importación cancelada.");
      throw Error(msg);
    }
  };
  const ff = (args, msg, timeout) =>
    tool(
      bin("ffmpeg"),
      ["-nostdin", "-hide_banner", "-loglevel", "error", ...tools, ...args],
      msg,
      timeout,
    );
  async function recognize(paths) {
    const folder = await resources.requireResource("ocr");
    if (resources.vision)
      return JSON.parse(
        await tool(
          path.join(folder, "recognize"),
          paths,
          "No se pudo leer la imagen.",
          300000,
        ),
      );
    const { createWorker } = require("tesseract.js");
    const worker = await createWorker(["spa", "eng"], 1, {
      langPath: folder,
      cacheMethod: "none",
      gzip: false,
      errorHandler: () => {},
    });
    const texts = [];
    try {
      for (const file of paths) {
        signal.throwIfAborted();
        const { data } = await worker.recognize(file);
        texts.push(data.text);
      }
      return texts;
    } finally {
      await worker.terminate();
    }
  }
  try {
    if (scan) {
      report("Leyendo página escaneada");
      const image = temp("pagina.jpg");
      await fs.writeFile(image, file);
      return { text: (await recognize([image]))[0] || "" };
    }
    if (["doc", "rtf", "odt"].includes(ext)) {
      if (process.platform !== "darwin")
        throw Error("Convierte este archivo a DOCX o PDF con texto.");
      const text = await tool(
        "/usr/bin/textutil",
        ["-convert", "txt", "-format", ext, "-stdout", "-noload", file],
        "No pude leer el documento.",
      );
      return { text };
    }
    if (
      ["jpg", "jpeg", "png", "heic", "tif", "tiff", "webp", "bmp"].includes(ext)
    ) {
      report("Reconociendo el texto de la imagen");
      const [text] = await recognize([file]);
      if (!text) throw Error("No se detectó texto en esta imagen.");
      return { text };
    }
    if (
      !/^(mp4|mov|m4v|mkv|avi|webm|mpg|mpeg|mp3|wav|aac|m4a|flac|opus|ogg|aif|aiff|caf|3gp)$/.test(
        ext,
      )
    )
      throw Error("Formato no compatible.");
    const metadata = JSON.parse(
      await tool(
        bin("ffprobe"),
        [
          "-v",
          "error",
          ...tools,
          "-show_entries",
          "format=duration:stream=codec_type:stream_disposition=attached_pic",
          "-of",
          "json",
          file,
        ],
        "No pude leer las pistas del archivo.",
      ),
    );
    const seconds = Number(metadata.format?.duration);
    if (!(seconds > 0) || seconds > 4 * 3600)
      throw Error(
        "Se necesita una duración válida de hasta cuatro horas por archivo.",
      );
    const video = metadata.streams.some(
      (x) => x.codec_type === "video" && !x.disposition?.attached_pic,
    );
    const audio = metadata.streams.some((x) => x.codec_type === "audio");
    if (!audio && !video) throw Error("Sin pistas de audio ni de video.");
    if (video) await resources.requireResource("ocr");
    if (audio) await resources.requireResource("voice");
    let text = "",
      frames = [],
      warnings = [];
    if (audio) {
      report(video ? "Separando el audio del video" : "Preparando el audio");
      await ff(
        [
          "-i",
          file,
          "-map",
          "0:a:0",
          "-vn",
          "-ac",
          "1",
          "-ar",
          "16000",
          "-c:a",
          "pcm_s16le",
          temp("audio.wav"),
        ],
        "No pude convertir la pista de audio.",
        900000,
      );
      report("Transcribiendo con Whisper en tu equipo");
      const { initWhisper } = require("@fugood/whisper.node");
      const ctx = await initWhisper({
        filePath: await resources.requireResource("voice"),
        useGpu: false,
      });
      try {
        signal.throwIfAborted();
        const { promise, stop } = ctx.transcribeFile(temp("audio.wav"), {
          language: "auto",
        });
        const cancel = () => void stop().catch(() => {});
        signal.addEventListener("abort", cancel, { once: true });
        try {
          const transcript = await promise;
          if (signal.aborted || transcript.isAborted)
            throw Error("Importación cancelada.");
          text = transcript.segments
            .map(
              (x) =>
                (video ? "[" + ts(x.t0 / 1000) + "] " : "") + x.text.trim(),
            )
            .join("\n")
            .trim();
        } finally {
          signal.removeEventListener("abort", cancel);
        }
      } finally {
        await ctx.release();
      }
    } else if (video)
      warnings.push(
        "Video sin pista de audio. Solo se extrajeron imágenes y texto visual.",
      );
    if (video) {
      const count = Math.min(
        24,
        Math.max(seconds >= 2 ? 3 : 1, Math.ceil(seconds / 20)),
      );
      const paths = [];
      for (let i = 0; i < count; i++) {
        const pos = Math.max(0, ((i + 0.35) * seconds) / count - 0.15);
        report("Extrayendo imagen " + (i + 1) + " de " + count);
        const dest = temp("captura" + i + ".jpg");
        await ff(
          [
            "-ss",
            pos.toFixed(3),
            "-i",
            file,
            "-map",
            "0:V:0",
            "-an",
            "-frames:v",
            "1",
            "-vf",
            "scale=1280:960:force_original_aspect_ratio=decrease:force_divisible_by=2",
            "-q:v",
            "3",
            dest,
          ],
          "No se pudo extraer una imagen del video.",
        );
        if (existsSync(dest)) {
          paths.push(dest);
          frames.push({
            time: ts(pos),
            url:
              "data:image/jpeg;base64," +
              (await fs.readFile(dest)).toString("base64"),
          });
        }
      }
      if (!frames.length) throw Error("El video no produjo imágenes legibles.");
      report("Leyendo el texto de las capturas");
      const visual = await recognize(paths);
      const seen = new Set();
      let notes = [];
      visual.forEach((s, i) => {
        frames[i].caption = s.trim();
        const lines = s
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length >= 3 && !seen.has(l) && seen.add(l));
        if (lines.length)
          notes.push("[" + frames[i].time + "] " + lines.join("\n"));
      });
      text = [
        text && "Transcripción\n" + text,
        notes.length && "Texto en pantalla\n" + notes.join("\n\n"),
      ]
        .filter(Boolean)
        .join("\n\n");
    }
    return { text, frames, warnings };
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}
module.exports = { extract };
