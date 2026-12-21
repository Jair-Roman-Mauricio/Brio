import { unzipSync, strFromU8 } from "fflate";
const nodes = (e, name) => Array.from(e.getElementsByTagNameNS("*", name));
const words = (e) =>
  nodes(e, "t")
    .map((t) => t.textContent)
    .join("");
export async function office(file) {
  const valid =
    /^(word\/document|ppt\/slides\/slide\d+|xl\/sharedStrings|xl\/worksheets\/sheet\d+)\.xml$/;
  let total = 0;
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(e) {
      if (!valid.test(e.name)) return false;
      total += e.originalSize;
      if (total > 24 * 1024 * 1024)
        throw Error(
          "El contenido de Office es demasiado grande. Divide el archivo.",
        );
      return true;
    },
  });
  function parse(key) {
    const xml = strFromU8(entries[key]);
    if (/<!DOCTYPE/i.test(xml)) throw Error("Documento XML no compatible.");
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    if (nodes(doc, "parsererror").length)
      throw Error("No se pudo interpretar el documento.");
    return doc;
  }
  const shared = "xl/sharedStrings.xml";
  const strings = entries[shared] ? nodes(parse(shared), "si").map(words) : [];
  let expanded = 0;
  return Object.keys(entries)
    .filter((k) => k !== shared)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .map((key, i) => {
      const doc = parse(key);
      const content = key.startsWith("xl/")
        ? nodes(doc, "row")
            .map((row) => {
              // Spreadsheet XML can omit blank cells entirely.
              const fields = [];
              for (const c of nodes(row, "c")) {
                const letters = /^[A-Z]{1,3}/.exec(
                  c.getAttribute("r") || "",
                )?.[0];
                const column = letters
                  ? [...letters].reduce(
                      (n, ch) => n * 26 + ch.charCodeAt(0) - 64,
                      0,
                    ) - 1
                  : fields.length;
                const v = nodes(c, "v")[0]?.textContent || "";
                const type = c.getAttribute("t");
                const value =
                  type === "s"
                    ? strings[v] || ""
                    : type === "inlineStr"
                      ? words(c)
                      : v;
                expanded +=
                  value.length + Math.max(0, column + 1 - fields.length);
                if (column >= 16384 || expanded > 24 * 1024 * 1024)
                  throw Error(
                    "Divide la hoja de cálculo en partes más pequeñas.",
                  );
                fields[column] = value;
              }
              return fields.join("\t");
            })
            .join("\n")
        : nodes(doc, "p").map(words).join("\n");
      if (!content.trim()) return "";
      const header = key.startsWith("ppt/")
        ? "Diapositiva "
        : key.startsWith("xl/")
          ? "Hoja "
          : "";
      return (header ? header + (i + 1) + "\n" : "") + content.trimEnd();
    })
    .filter(Boolean)
    .join("\n\n");
}
