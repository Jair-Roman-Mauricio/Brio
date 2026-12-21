const fs = require("node:fs");
const path = require("node:path");
function createStorage(dir) {
  function atomic(name, data) {
    let file = path.join(dir, name);
    fs.writeFileSync(file + ".tmp", data, { mode: 0o600 });
    fs.renameSync(file + ".tmp", file);
  }
  function captureFile(id) {
    if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id))
      throw Error("Mazo inválido.");
    return "capturas-" + id + ".json";
  }
  function checked(data) {
    if (
      !Array.isArray(data?.decks) ||
      data.decks.some(
        (d) =>
          !d ||
          typeof d.id !== "string" ||
          typeof d.title !== "string" ||
          !Array.isArray(d.cards) ||
          !Array.isArray(d.history) ||
          (d.session &&
            (!Array.isArray(d.session.order) ||
              !Array.isArray(d.session.entries))),
      ) ||
      new Set(data.decks.map((d) => d.id)).size !== data.decks.length
    )
      throw Error("Biblioteca inválida.");
    return data;
  }
  return {
    atomic,
    library: {
      storeCaptures: (id, frames) => {
        const name = captureFile(id);
        if (frames === null)
          return fs.rmSync(path.join(dir, name), { force: true });
        if (
          !Array.isArray(frames) ||
          !frames.every(
            (f) =>
              typeof f.url === "string" &&
              f.url.startsWith("data:image/jpeg;base64,"),
          )
        )
          throw Error("Imágenes inválidas.");
        atomic(name, JSON.stringify(frames));
      },
      captures: async (id) =>
        JSON.parse(
          await fs.promises.readFile(path.join(dir, captureFile(id)), "utf8"),
        ),
      load: () =>
        fs.existsSync(path.join(dir, "library.json"))
          ? checked(
              JSON.parse(
                fs.readFileSync(path.join(dir, "library.json"), "utf8"),
              ),
            )
          : null,
      save: (data) => {
        checked(data);
        atomic("library.json", JSON.stringify(data));
        return true;
      },
    },
  };
}
module.exports = { createStorage };
