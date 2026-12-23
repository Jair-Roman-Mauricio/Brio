const { _electron } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
async function run() {
  fs.mkdirSync("test-results", { recursive: true });
  const dir = fs.mkdtempSync(path.resolve("test-results/route-"));
  const app = await _electron.launch({
    executablePath: process.argv[2] || require("electron"),
    args: [...(process.argv[2] ? [] : ["."]), "--user-data-dir=" + dir],
    env: { ...process.env, BRIO_QA_DIR: dir, HOME: dir, USERPROFILE: dir },
  });
  console.log(dir);
  try {
    assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), dir);
    const p = await app.firstWindow();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (["error", "warning"].includes(m.type())) errors.push(m.text());
    });
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    const size = async (w, h) => {
      await app.evaluate(
        ({ BrowserWindow }, [w, h]) =>
          BrowserWindow.getAllWindows()[0].setContentSize(w, h),
        [w, h],
      );
      await p.waitForFunction((w) => innerWidth === w, w);
    };
    const shot = async (n) => {
      await p.evaluate(() => document.fonts.ready);
      await p.screenshot({ path: dir + "/" + n + ".png" });
      assert(
        await p.evaluate(() =>
          [
            document.documentElement,
            ...document.querySelectorAll("dialog, .topic-route, .route-plan"),
          ].every((el) => el.scrollWidth <= el.clientWidth + 1),
        ),
        n,
      );
    };
    const load = () => p.evaluate(() => window.brio.load());
    p.setDefaultTimeout(6500);
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler("ask");
      let seq = 0;
      ipcMain.handle("ask", (_e, q) => {
        const data = JSON.parse(q.input);
        if (data.blocks) {
          const last = data.blocks.length;
          if (globalThis.testTenTopics) {
            const topics = [
              "Pronombres y verbo be",
              "Días de la semana",
              "Números cardinales",
              "Negación y preguntas",
              "Origen y nacionalidad",
              "Adjetivos posesivos",
              "Vocabulario de aula",
              "Deletreo y correo",
              "Pronunciación y acento",
              "Nombre y contraste It’s/Its",
            ];
            return {
              sections: [4, 2, 4, 4, 3, 4, 2, 3, 3, 2].map((n, i) => ({
                title: topics[i],
                skills: Array.from(
                  { length: n },
                  (_, j) => "Objetivo " + (j + 1),
                ),
                blocks: data.blocks.map((b) => b.id),
              })),
            };
          }
          return {
            sections: [
              {
                title: "Pronombres y verbo be",
                skills: ["Elegir la forma del verbo", "Presentarse en clase"],
                blocks: [1],
              },
              {
                title: "Preguntas y negaciones",
                skills: ["Pedir información personal", "Negar una afirmación"],
                blocks: [Math.min(2, last)],
              },
              {
                title: "Origen, días y números",
                skills: [
                  "Expresar la nacionalidad",
                  "Decir una cantidad",
                  "Identificar días",
                ],
                blocks: data.blocks.map((b) => b.id),
              },
              {
                title: "Posesivos",
                skills: ["Identificar al dueño"],
                blocks: [last],
              },
            ],
          };
        }
        if (globalThis.testTenTopics) globalThis.batchCalls++;
        if (!data.secuencia) throw Error("Consulta inesperada");
        return {
          cards: data.secuencia.map((skill) => ({
            skill,
            topic: data.objetivos[skill - 1],
            q: "Escribe una frase con la estructura indicada.",
            context: "Hablas con una compañera.",
            situation: "La pregunta " + ++seq + " es fácil.",
            answer: "Question " + seq + " is easy.",
            hint: "Recuerda la concordancia.",
            why: "Se usa el singular.",
            options: [],
          })),
        };
      });
    });
    await click("Explorar sin clave");
    await p.evaluate(() =>
      window.brio.configure({
        provider: "DeepSeek",
        key: "demo",
        model: "demo",
        remember: false,
      }),
    );
    await p.reload();
    await p.locator(".tile").first().click();
    await click("Organizar por temas");
    await click("Analizar temas");
    await click("Volver");
    await click("Cerrar");
    assert.equal((await load()).decks[0].count, 6);
    await click("Inicio");
    if (process.env.BRIO_PDF)
      await p.locator("input[type=file]").setInputFiles(process.env.BRIO_PDF);
    else {
      await p
        .getByLabel("Apuntes", { exact: true })
        .fill(require("../src/lessons.json")[0]);
      await click("Preparar mazo");
    }
    await p.locator("dialog select").nth(2).selectOption("lang");
    assert.equal(await p.locator("dialog select").nth(3).inputValue(), "auto");
    await click("Analizar temas");
    await p.getByText("Tu ruta de estudio").waitFor();
    assert.match(
      await p.locator(".route-plan").innerText(),
      /4 temas\s*·\s*16 ejercicios/,
    );
    await shot("plan");
    await size(390, 844);
    await shot("plan-mobile");
    // A manual increase still allows multiple batches per topic.
    for (const [i, count] of [8, 8, 10, 10].entries())
      await p.locator(".route-plan select").nth(i).selectOption(String(count));
    await click("Generar 36 ejercicios");
    await p.locator(".topic-route").waitFor();
    assert.equal(await p.locator(".topic-route .node").count(), 36);
    await shot("route-mobile");
    await size(1340, 890);
    await shot("route");
    await click("Cambiar tema");
    await p.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter((a) => a instanceof CSSTransition)
          .map((a) => a.finished),
      ),
    );
    await shot("route-dark");
    await click("Cambiar tema");
    await p.locator(".topic-route summary").nth(1).click();
    await p
      .locator(".topic-route details")
      .nth(1)
      .locator("button.orb")
      .first()
      .click();
    await p.getByText(/Tramo 2 de 4/).waitFor();
    await shot("quiz");
    await click("Revelar");
    await click("Siguiente");
    await click("Pausar");
    await p.locator(".topic-route details[open]").waitFor();
    assert.match(
      await p.locator(".topic-route details[open] summary").innerText(),
      /1\/8/,
    );
    await p.reload();
    await p.locator(".tile").first().click();
    await size(390, 844);
    await shot("progress");
    await click("Continuar");
    await p.getByText("2 de 8 en este tema").waitFor();
    await shot("quiz-mobile");
    await click("Pausar");
    await click("Regenerar");
    await click("Regenerar ahora");
    await p.getByText(/Versión 2 ·/).waitFor();
    const deck = (await load()).decks[0];
    assert.equal(deck.count, 36);
    assert.equal(deck.cards[0].situation, "La pregunta 37 es fácil.");
    if (process.env.BRIO_PDF) {
      await app.evaluate(() => {
        globalThis.testTenTopics = true;
        globalThis.batchCalls = 0;
      });
      await size(1340, 890);
      await click("Inicio");
      await p.locator("input[type=file]").setInputFiles(process.env.BRIO_PDF);
      await p.locator("dialog select").nth(2).selectOption("lang");
      await click("Analizar temas");
      await p.getByText("Tu ruta de estudio").waitFor();
      const plan = p.locator(".route-plan");
      const values = await plan
        .locator("select")
        .evaluateAll((nodes) => nodes.map((n) => Number(n.value)));
      const total = values.reduce((n, x) => n + x, 0);
      console.log("PDF · 10 temas", values, total);
      assert(total >= 30 && total <= 40);
      assert.match(await plan.innerText(), /10 consultas/);
      assert.equal(values[1], 3);
      await shot("ten-topics");
      await click("Generar " + total + " ejercicios");
      await p.locator(".topic-route").waitFor();
      assert.equal(await p.locator(".topic-route .node").count(), total);
      assert.equal(await app.evaluate(() => globalThis.batchCalls), 10);
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS · ruta por temas, 36 ejercicios, progreso y regeneración",
    );
  } finally {
    await app.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
