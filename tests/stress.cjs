// Run against a throwaway profile, never the student's library.
const { _electron } = require("playwright"),
  fs = require("node:fs"),
  assert = require("node:assert/strict"),
  path = require("node:path");
fs.mkdirSync("test-results", { recursive: true });
const dir = fs.mkdtempSync(path.resolve("test-results/stress-"));
const results = [],
  errors = [];
const test = (label, passed, actual) => {
  results.push({ label, passed, actual });
  console.log(
    passed ? "OK" : "FAIL",
    label,
    JSON.stringify(actual)?.slice(0, 140) || "",
  );
};
async function run() {
  const app = await _electron.launch({
    executablePath: process.argv[2] || require("electron"),
    args: process.argv[2]
      ? ["--user-data-dir=" + dir]
      : [".", "--user-data-dir=" + dir],
    env: { ...process.env, BRIO_QA_DIR: dir, HOME: dir, USERPROFILE: dir },
  });
  try {
    assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), dir);
    const p = await app.firstWindow();
    p.setDefaultTimeout(6000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (["warning", "error"].includes(m.type()))
        errors.push(m.text().slice(0, 200));
    });
    const btn = (name) => p.getByRole("button", { name, exact: true }).first();
    const click = async (name) => btn(name).click();
    const size = async (w, h = 850, zoom = 1) => {
      await app.evaluate(
        ({ BrowserWindow }, [w, h, zoom]) => {
          const win = BrowserWindow.getAllWindows()[0];
          win.setContentSize(w, h);
          win.webContents.setZoomFactor(zoom);
        },
        [w, h, zoom],
      );
      await p.waitForFunction((w) => Math.abs(innerWidth - w) <= 2, w / zoom);
    };
    const view = async (name) => {
      await p.evaluate(async () => {
        await document.fonts.ready;
        await Promise.allSettled(
          [...document.images].map((img) => img.decode()),
        );
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
      });
      await p.waitForTimeout(70);
      const overflow = await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            "main,main button,main h1,main h2,main small,main .panel,main .between,main .node,dialog",
          ),
        ]
          .filter(
            (el) =>
              el.clientWidth &&
              el.scrollWidth > el.clientWidth + 2 &&
              getComputedStyle(el).overflowX !== "hidden",
          )
          .map(
            (el) =>
              el.tagName +
              "." +
              el.className +
              " " +
              (el.scrollWidth - el.clientWidth),
          ),
      );
      if (await p.evaluate(() => devicePixelRatio <= 2))
        await p.screenshot({ path: dir + "/" + name + ".png" });
      else {
        const png = await app.evaluate(async ({ BrowserWindow }) =>
          (await BrowserWindow.getAllWindows()[0].webContents.capturePage())
            .toPNG()
            .toString("base64"),
        );
        fs.writeFileSync(dir + "/" + name + ".png", Buffer.from(png, "base64"));
      }
      const overlaps = await p.evaluate(
        () =>
          [...document.querySelectorAll(".node")].filter(
            (n) =>
              n.nextElementSibling &&
              n.querySelector("b").getBoundingClientRect().bottom >
                n.nextElementSibling.getBoundingClientRect().top,
          ).length,
      );
      test(name, !overflow.length && !overlaps, { overflow, overlaps });
    };
    const save = async (data) => {
      await p.evaluate((db) => window.brio.save(db), data);
      await p.reload();
      await p.locator("main.home").waitFor();
    };
    const load = () => p.evaluate(() => window.brio.load());
    await click("Explorar sin clave");
    await p.locator(".tile").first().waitFor();
    const demo = await load(),
      first = demo.decks[0];
    const ids = [
      "Instituto_Interuniversitario_de_Investigación_Interdisciplinaria_en_Inteligencia_Artificial_y_Datos_Aplicados",
      "日本語の文法と発音 — 自己紹介 🇵🇪",
      "Á",
      "Fundamentos de lógica",
      "Fundamentos de lógica",
    ];
    const mixed = demo.decks.map((d, i) => ({
      ...d,
      title: ids[i],
      area: i % 2 ? "Matemáticas e ingeniería" : "Diseño y comunicación",
      seed: undefined,
      ai: true,
      cards: d.cards.map((c) => ({ ...c, topic: ids[0].slice(0, 100) })),
    }));
    const row = {
      ...first.cards[0],
      q: "Describe el tipo de variable que requiere la función.",
      answer: "cadena de caracteres",
      options: [],
    };
    const study = {
      ...first,
      ai: true,
      seed: undefined,
      area: "General",
      method: "recall",
      cards: [row, { ...row, q: "¿Cuál es el nombre del dato?" }],
      count: 2,
      session: { order: [0, 1], entries: [] },
    };
    await save({ ...demo, decks: [study] });
    const resume = async () => {
      await p.locator(".tile").first().click();
      await click("Continuar");
    };
    await resume();
    const reply = p.getByLabel("Respuesta", { exact: true });
    await reply.fill("Respuesta en proceso");
    await click("Pausar");
    await click("Continuar");
    test(
      "borrador al pausar",
      (await reply.inputValue()) === "Respuesta en proceso",
    );
    await click("Revelar");
    await click("Pausar");
    await click("Continuar");
    test(
      "pausar tras revelar conserva el fallo",
      (await btn("Siguiente").isVisible()) ||
        (await load()).decks[0].session.entries.length === 1,
    );
    await p.reload();
    await resume();
    test("fallo persistente al recargar", await btn("Siguiente").isVisible());
    await click("Siguiente");
    test(
      "siguiente ficha limpia",
      (await reply.inputValue()) === "" &&
        !(await load()).decks[0].session.pending,
    );
    await save({
      ...demo,
      decks: [
        {
          ...study,
          session: null,
          history: [
            {
              method: "choice",
              at: Date.now(),
              version: 0,
              round: 3,
              entries: [{ ...row, ok: true }],
              score: 1,
            },
          ],
        },
      ],
    });
    test(
      "porcentaje de versión nueva",
      (await p
        .locator(".tile .track i")
        .first()
        .evaluate((el) => el.style.width)) === "0%",
    );
    // Run each method to completion through its real controls.
    const examples = {
      flash: ["¿Qué palabra significa «ventana»?", "window"],
      choice: ["¿Cuánto es 3 + 1?", "4"],
      recall: ["¿Qué palabra usas para «libro»?", "book"],
      blur: [
        "Recuerda tres operadores aritméticos.",
        "• suma\n• resta\n• multiplicación",
      ],
      teach: [
        "Explica por qué se usa un índice.",
        "Permite localizar un dato, como en un diccionario.",
      ],
      code: [
        "print(3 + 1)\n\n¿Qué se imprime y por qué?",
        "4 porque 3 + 1 es 4.",
      ],
      worked: [
        "1 + 2 = ___\n\nCompleta el cálculo.",
        "3 porque sumamos dos a uno.",
      ],
      case: [
        "Un cliente pide un libro agotado. ¿Qué propones?",
        "Ofrecer una reserva.",
      ],
      lang: ["Usa el presente simple en inglés.", "His sister is in class."],
      mix: ["¿Cuántos minutos son dos horas?", "120 porque hay 60 por hora."],
    };
    for (const [method, [q, answer]] of Object.entries(examples)) {
      const card = {
        ...row,
        q,
        answer,
        options: method === "choice" ? ["1", "4", "5", "8"] : [],
        ...(method === "lang"
          ? { situation: "La hermana de Carlos está en clase." }
          : {}),
      };
      await save({
        ...demo,
        decks: [{ ...study, method, cards: [card], count: 1, session: null }],
      });
      await p.locator(".tile").first().click();
      await click("Estudiar mazo");
      if (method === "flash") {
        await click("Voltear ficha");
        await click("Lo acerté");
      } else {
        if (method === "choice")
          await p.locator(".choices button").filter({ hasText: "4" }).click();
        else await reply.fill(answer);
        await click("Comprobar");
      }
      await click("Ver resultados");
      await btn("Volver al mazo").waitFor();
      const ended = (await load()).decks[0];
      test(
        "fin de ronda con " + method,
        ended.history[0].score === 1 &&
          !ended.session &&
          ended.round === 1 &&
          ended.history[0].method === method,
      );
    }
    await save(demo);
    const { zipSync, strToU8 } = require("fflate");
    const workbook = zipSync({
      "xl/worksheets/sheet1.xml": strToU8(
        '<worksheet><sheetData><row><c r="A1"><v>10</v></c><c r="C1"><v>30</v></c></row></sheetData></worksheet>',
      ),
    });
    await p.locator("input[type=file]").setInputFiles([
      { name: "vacio.txt", mimeType: "text/plain", buffer: Buffer.alloc(0) },
      {
        name: "columnas.xlsx",
        mimeType: "application/octet-stream",
        buffer: Buffer.from(workbook),
      },
    ]);
    await p.locator("dialog textarea").waitFor();
    test(
      "columna B vacía conservada",
      (await p.locator("dialog textarea").inputValue()).includes("10\t\t30"),
    );
    test(
      "nombre del primer documento legible",
      (await p.locator("dialog input").first().inputValue()) === "columnas",
    );
    await click("Cerrar");
    await save({ ...demo, decks: [] });
    await view("vacio");
    test("estudio desactivado sin mazos", await btn("Estudiar").isDisabled());
    await click("Desafío");
    await view("desafio-vacio");
    await click("Añadir mazo");
    await click("Cerrar");
    for (const [w, h, zoom] of [
      [1340, 890, 1],
      [960, 660, 1],
      [390, 844, 1],
      [360, 640, 1],
      [1280, 900, 2],
      [640, 1160, 2],
    ]) {
      await size(w, h, zoom);
      for (const [label, db] of [
        ["demo", demo],
        ["limites", { ...demo, decks: mixed, dark: true }],
      ]) {
        await save(db);
        await view(label + "-" + w);
        if (label === "demo") continue;
        const go = async (name) => {
          if (await btn("Menú").isVisible()) await click("Menú");
          await click(name);
        };
        await go("Mis mazos");
        await view("biblioteca-" + w);
        await p.locator(".tile").first().click();
        await view("ruta-" + w);
        await click("Estudiar mazo");
        await view("practica-" + w);
        await go("Desafío");
        await view("reto-" + w);
        await go("Métodos");
        await view("metodos-" + w);
      }
    }
    await size(1340, 890);
    await save({
      ...demo,
      decks: Array.from({ length: 1000 }, (_, n) => ({
        ...first,
        id: "deck-" + n,
        title: "Inglés · Tema " + n,
      })),
    });
    let start = Date.now();
    await click("Mis mazos");
    await p.locator(".tile").last().waitFor();
    const search = p.locator("input[type=search]");
    await search.fill(" ingles · tema 999 ");
    await p.waitForFunction(
      () => document.querySelectorAll(".tile").length === 1,
    );
    test(
      "búsqueda entre mil mazos",
      (await p.locator(".tile").innerText()).includes("999"),
      Date.now() - start,
    );
    await save(demo);
    await p.emulateMedia({ reducedMotion: "reduce" });
    await btn("Estudiar").hover();
    test(
      "movimiento reducido",
      await btn("Estudiar").evaluate(
        (el) => getComputedStyle(el).transform === "none",
      ),
    );
    await p.locator(".tile").first().click();
    await click("Materiales");
    await click("Eliminar mazo");
    await click("Cerrar");
    test("cancelar eliminación", (await load()).decks.length === 5);
    await click("Eliminar mazo");
    const confirm = () => p.locator("dialog .destructive").click();
    await confirm();
    await p.waitForFunction(
      () => document.querySelectorAll(".tile").length === 4,
    );
    await p.reload();
    await p.locator(".tile").first().waitFor();
    test("borrado persistente", (await load()).decks.length === 4);
    await size(1340, 890);
    const original = (await load()).decks;
    await p.locator(".remove-card").nth(1).click();
    test(
      "confirmación identifica el mazo de Inicio",
      (await p.locator("dialog strong").innerText()).includes(
        original[1].title,
      ),
    );
    await click("Cancelar");
    assert.deepEqual((await load()).decks, original);
    await click("Mis mazos");
    await view("delete-library");
    await p.locator("input[type=search]").fill(original[2].title);
    await p.locator(".remove-card").click();
    await view("delete-dialog");
    await p.keyboard.press("Escape");
    assert.deepEqual((await load()).decks, original);
    await size(390, 844);
    await view("delete-mobile");
    await p.locator(".remove-card").click();
    await view("delete-dialog-mobile");
    await confirm();
    await p.locator("dialog").waitFor({ state: "detached" });
    test(
      "borrado filtrado",
      !(await load()).decks.some((x) => x.id === original[2].id),
    );
    assert.equal(
      await p.locator("input[type=search]").inputValue(),
      original[2].title,
    );
    await p.locator("input[type=search]").fill("");
    await p.locator(".tile").first().click();
    await view("delete-route-mobile");
    await click("Eliminar mazo");
    await confirm();
    await p.locator(".tile").first().waitFor();
    for (let n = 2; n > 0; n--) {
      assert.equal(await p.locator(".tile").count(), n);
      await p.locator(".remove-card").first().click();
      await confirm();
      await p.locator("dialog").waitFor({ state: "detached" });
    }
    await size(1340, 890);
    await p.reload();
    await p.locator("main.home").waitFor();
    test(
      "último mazo no reaparece",
      !(await load()).decks.length && (await btn("Estudiar").isDisabled()),
    );
    test("consola", !errors.length, errors);
  } finally {
    fs.writeFileSync(dir + "/report.json", JSON.stringify(results, null, 2));
    console.log(dir);
    await app.close();
  }
  assert.equal(results.filter((t) => !t.passed).length, 0);
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
