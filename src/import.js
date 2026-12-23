import { getDocument, PDFWorker } from "pdfjs-dist/build/pdf.mjs";
import PdfThread from "pdfjs-dist/build/pdf.worker.min.mjs?worker&inline";
import { office } from "./office";
const media =
  "mp4 mov m4v mkv avi webm mpg mpeg 3gp mp3 wav aac m4a flac opus ogg aif aiff caf".split(
    " ",
  );
const native = "doc rtf odt jpg jpeg png heic tif tiff webp bmp".split(" ");
const plain = "txt md markdown csv tsv vtt srt json".split(" ");
export const accept = [
  ...plain,
  ...media,
  ...native,
  "pdf",
  "docx",
  "pptx",
  "xlsx",
]
  .map((e) => "." + e)
  .join(",");
async function scanPage(page) {
  const size = page.getViewport({ scale: 1 });
  const scale = Math.min(2.5, 2300 / Math.max(size.width, size.height));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  try {
    await page.render({ canvasContext: canvas.getContext("2d"), viewport })
      .promise;
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.93),
    );
    if (!blob) throw Error("No se pudo leer la página escaneada.");
    return (
      await window.brio.scan(new Uint8Array(await blob.arrayBuffer()))
    ).text.trim();
  } finally {
    canvas.width = canvas.height = 0;
  }
}
export async function readFile(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (media.includes(ext)) return window.brio.extract(file);
  if (file.size > 25 * 1024 * 1024)
    throw Error("El archivo supera 25 MB. Divide el documento.");
  if (native.includes(ext)) return window.brio.extract(file);
  let text;
  const warnings = [];
  if (/\.pdf$/i.test(file.name)) {
    // Keep the parser and its worker in the same build as the open window.
    // Updating the app must not invalidate a lazy file:// URL on first use.
    const data = await file.arrayBuffer();
    const port = new PdfThread();
    let worker, task;
    try {
      worker = new PDFWorker({ port });
      task = getDocument({
        data,
        worker,
        disableWorkerRendering: true,
        isEvalSupported: false,
        useSystemFonts: true,
      });
      const doc = await task.promise,
        pages = [];
      if (doc.numPages > 150)
        throw Error("Divide el PDF en secciones de hasta 150 páginas.");
      for (let i = 1; i <= doc.numPages; i++) {
        let page;
        try {
          page = await doc.getPage(i);
          let bits = (await page.getTextContent()).items
            .filter((x) => typeof x.str === "string")
            .map((x) => x.str + (x.hasEOL ? "\n" : " "))
            .join("")
            .trim();
          if (!bits) bits = await scanPage(page);
          if (bits) pages.push("Página " + i + "\n" + bits);
          else
            warnings.push(file.name + " · Página " + i + " sin texto legible.");
        } catch (e) {
          if (e.name === "AbortError" || /cancelad/i.test(e.message)) throw e;
          warnings.push(file.name + " · Página " + i + " · " + e.message);
        } finally {
          page?.cleanup();
        }
      }
      text = pages.join("\n\n");
    } catch (e) {
      if (e.name === "PasswordException")
        throw Error(
          "Este PDF requiere una contraseña. Importa una copia desbloqueada.",
        );
      if (e.name === "InvalidPDFException" || (!data.byteLength && !task))
        throw Error(
          "No se pudo leer el PDF. Comprueba que esté completo y vuelve a intentarlo.",
        );
      if (
        /dynamically imported module|worker failed|file:\/\//i.test(e.message)
      )
        throw Error(
          "No se pudo iniciar el lector de PDF. Cierra Brío por completo y vuelve a abrirlo.",
        );
      throw e;
    } finally {
      try {
        await task?.destroy();
      } finally {
        worker?.destroy();
        port.terminate();
      }
    }
  } else if (plain.includes(ext)) text = await file.text();
  else if (["docx", "pptx", "xlsx"].includes(ext)) text = await office(file);
  else
    throw Error(
      "Formato no compatible. Elige un documento, imagen, audio o video.",
    );
  if (!text.trim())
    throw Error(warnings[0] || "No se encontró texto legible en el archivo.");
  return { text: text.trimEnd(), warnings };
}
