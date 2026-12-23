const { _electron: electron } = require("playwright"),
  http = require("node:http"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
let app,
  p,
  requests = [],
  errors = [],
  fail = false;
let server = http.createServer(async (req, res) => {
  let body = "";
  for await (let bit of req) body += bit;
  const data = JSON.parse(body),
    q = JSON.parse(data.messages.at(-1).content);
  requests.push(q);
  if (fail) {
    res.writeHead(429);
    return res.end();
  }
  const cards = [
    "Clase",
    "Ciudad",
    "Viaje",
    "Hotel",
    "Deporte",
    "Parque",
    "Escuela",
    "Vecino",
  ].map((n, i) => ({
    q:
      "Completa en " +
      n +
      " versión " +
      q.version +
      " el saludo del lugar " +
      n,
    answer: "Hello",
    options:
      q.metodo === "choice" ? ["Hello", "No", "Thank you", "Goodbye"] : [],
    points: ["Saludar", "Presentarse", "Despedirse"],
    topic: n,
    hint: "Es un saludo",
    why: "Hello significa hola",
  }));
  if (q.metodo === "lang") {
    const situations = [
      "La hermana de él está en clase.",
      "El perro de Ana está en casa.",
      "Los hijos de Juan están en el parque.",
    ];
    const solutions = [
      "His sister is in class.",
      "Her dog is at home.",
      "His children are in the park.",
    ];
    cards.length = 3;
    cards.forEach((card, i) =>
      Object.assign(card, {
        situation: situations[i],
        context: ["Hablas de Carlos.", "Hablas de Ana.", "Hablas de Juan."][i],
        answer: solutions[i],
        q: "Escribe la oración en inglés usando el posesivo correcto y el verbo be.",
        hint: "Piensa en el dueño.",
        why: "El posesivo depende del dueño.",
      }),
    );
  }
  res.end(
    JSON.stringify({
      choices: [
        {
          message: {
            content: JSON.stringify(
              q.pregunta
                ? { explanation: "Explicación de prueba" }
                : q.reply
                  ? {
                      ok: true,
                      comment:
                        q.feedbackLanguage === "English"
                          ? "Correct"
                          : "Correcto",
                    }
                  : q.translate
                    ? {
                        cards: q.translate.map(({ id, q: task, context }) => ({
                          ...(context && {
                            context: context.replace(
                              "Hablas de",
                              "You are talking about",
                            ),
                          }),
                          id,
                          q: task.includes("posesivo")
                            ? "Write the sentence in English using the correct possessive and the verb be."
                            : "Complete the greeting at school " +
                              id +
                              " version " +
                              task.match(/versión (\d+)/)?.[1],
                          hint: "A greeting",
                          why: "Use a greeting.",
                        })),
                      }
                    : { cards },
            ),
          },
        },
      ],
    }),
  );
});
async function run() {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  fs.mkdirSync("test-results", { recursive: true });
  const dir = fs.mkdtempSync(path.resolve("test-results/session-"));
  app = await electron.launch({
    executablePath: process.argv[2] || require("electron"),
    args: process.argv[2]
      ? ["--user-data-dir=" + dir]
      : [".", "--user-data-dir=" + dir],
    env: { ...process.env, BRIO_QA_DIR: dir, HOME: dir, USERPROFILE: dir },
    timeout: 18000,
  });
  assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), dir);
  p = await app.firstWindow();
  p.setDefaultTimeout(4500);
  p.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") {
      errors.push(m.text().slice(0, 190));
      console.log(m.text().slice(0, 190));
    }
  });
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const shot = async (n) => {
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: "test-results/" + n + ".png" });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  };
  const size = (w, h) =>
    app.evaluate(
      ({ BrowserWindow }, [w, h]) =>
        BrowserWindow.getAllWindows()[0].setContentSize(w, h),
      [w, h],
    );
  await p.getByText("Bienvenido a Brío").waitFor();
  await shot("setup");
  const provider = p.locator("dialog select").first();
  const model = p.locator("#modelo");
  for (const name of [
    "Gemini",
    "Anthropic",
    "Groq",
    "Mistral",
    "OpenRouter",
    "OpenAI",
    "DeepSeek",
  ]) {
    await provider.selectOption({ label: name });
    assert((await model.locator("option").count()) >= 3);
  }
  assert.equal(await model.inputValue(), "deepseek-flash");
  await model.selectOption("deepseek-v4-pro");
  await model.selectOption("");
  await p.getByPlaceholder("Identificador del modelo").fill("local-example");
  await model.selectOption("deepseek-v4-pro");
  await provider.focus();
  for (const [w, h, label] of [
    [1340, 890, "deepseek"],
    [390, 844, "deepseek-mobile"],
  ]) {
    await size(w, h);
    await shot(label);
    const field = await provider.boundingBox();
    const arrow = await p.locator("dialog .dropdown svg").first().boundingBox();
    assert(Math.abs(field.x + field.width - arrow.x - arrow.width - 14) < 1);
    assert(
      Math.abs(field.y + field.height / 2 - arrow.y - arrow.height / 2) < 1,
    );
  }
  await size(1340, 890);
  await p.locator("input[type=password]").fill("test-only");

  await p.locator("input[type=checkbox]").uncheck();
  await click("Entrar a Brío");
  await app.evaluate(() => {
    globalThis.brioOriginalFetch = globalThis.fetch;
    let catalogCalls = 0;
    globalThis.fetch = async (url, request) => {
      if (
        url === "https://api.deepseek.com/models" &&
        request.headers.Authorization === "Bearer test-only" &&
        request.cache === "no-store"
      ) {
        catalogCalls++;
        if (catalogCalls === 1)
          return Response.json({
            data: [
              { id: "deepseek-v4-pro" },
              { id: "deepseek-flash", name: "DeepSeek-V4.1-Flash" },
            ],
          });
        if (catalogCalls > 2) return new Response("no", { status: 403 });
        return Response.json({
          data: [
            { id: "anterior", created: 1546300800 },
            { id: "prueba", created: 1577836800 },
            { id: "audio-only", created: 2100000000 },
            {
              id: "sin-texto",
              output_modalities: ["image"],
              created: 2090000000,
            },
            { id: "enero", created_at: "2025-01-01T00:00:00Z" },
            { id: "marzo", created: 1740787200000 },
            { id: "febrero", created: 1738368000 },
            { id: "diciembre", release_date: "2024-12-01" },
            { id: "prueba", created_at: "2025-04-01" },
            { id: "antiguo", created: 1609459200 },
          ],
        });
      }
      if (!request.body) {
        const { headers } = request;
        if (
          url.startsWith(
            "https://generativelanguage.googleapis.com/v1beta/models",
          ) &&
          headers["x-goog-api-key"] === "demo"
        )
          return Response.json({
            models: [
              {
                name: "models/texto",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/otros",
                supportedGenerationMethods: ["embedContent"],
              },
            ],
          });
        if (
          (url.startsWith("https://api.anthropic.com/v1/models") &&
            headers["x-api-key"] === "demo") ||
          (url.endsWith("/models") && headers.Authorization === "Bearer demo")
        )
          return Response.json({
            data: [
              { id: "texto" },
              { id: "texto" },
              { id: "modelo-embedding" },
            ],
          });
        return new Response("no", { status: 401 });
      }
      const { model } = JSON.parse(request.body);
      const valid =
        url === "https://api.deepseek.com/chat/completions" &&
        model === "deepseek-v4-pro" &&
        request.headers.Authorization === "Bearer test-only";
      return Response.json({
        choices: [{ message: { content: JSON.stringify({ valid }) } }],
      });
    };
  });
  assert.equal(
    (await p.evaluate(() => window.brio.ask({ system: "test", input: "test" })))
      .valid,
    true,
  );
  await click("Ajustes de IA");
  await click("Actualizar lista");
  const options = () =>
    model.locator("option").evaluateAll((nodes) => nodes.map((n) => n.value));
  await p.getByText(/2 modelos de texto/).waitFor();
  assert.deepEqual(await options(), ["deepseek-v4-pro", "deepseek-flash", ""]);
  assert.equal(await model.inputValue(), "deepseek-v4-pro");
  assert((await model.textContent()).includes("DeepSeek-V4.1-Flash"));
  await shot("catalog-two");
  await click("Actualizar lista");
  await p.getByText(/5 más recientes/).waitFor();
  const newest = ["prueba", "marzo", "febrero", "enero", "diciembre", ""];
  assert.deepEqual(await options(), newest);
  assert.equal(
    await p.getByPlaceholder("Identificador del modelo").inputValue(),
    "deepseek-v4-pro",
  );
  await shot("catalog-five");
  await size(390, 844);
  await shot("catalog-mobile");
  await size(1340, 890);
  await click("Actualizar lista");
  await p.getByText(/Se mantiene la lista anterior/).waitFor();
  assert.deepEqual(await options(), newest);
  await model.selectOption("prueba");
  await click("Guardar conexión");
  assert.equal(
    (await p.evaluate(() => window.brio.status())).settings.model,
    "prueba",
  );
  const lists = await p.evaluate(async () => {
    const result = {};
    for (const provider of Object.keys((await window.brio.status()).presets)) {
      if (provider !== "DeepSeek")
        result[provider] = await window.brio.models({
          provider,
          base: "http://localhost:1234/v1",
          key: "demo",
        });
    }
    return result;
  });
  assert.equal(Object.keys(lists).length, 7);
  for (const rows of Object.values(lists))
    assert.deepEqual(
      rows.items.map((item) => item.id),
      ["texto"],
    );
  await assert.rejects(
    p.evaluate(() =>
      window.brio.models({
        provider: "Compatible con OpenAI",
        key: "",
        base: "https://example.org/v1",
      }),
    ),
    /clave/,
  );
  console.log("PASS · modelos por proveedor y aislamiento de claves");
  await app.evaluate(() => {
    globalThis.fetch = globalThis.brioOriginalFetch;
    delete globalThis.brioOriginalFetch;
  });
  await click("Ajustes de IA");
  await click("Olvidar conexión");
  await p.reload();
  await p.locator(".tile").first().waitFor();
  await shot("desktop");
  const note = p.getByLabel("Apuntes", { exact: true });
  await note.fill("Una prueba de apuntes largos. ".repeat(120));
  await click("Ampliar apuntes");
  await p.locator(".editor textarea").fill("Texto editado sin perder cambios.");
  await p.keyboard.press("Escape");
  assert.equal(await note.inputValue(), "Texto editado sin perder cambios.");
  await note.fill("");
  await click("Descargas");
  await p.getByText("Audio y video", { exact: true }).waitFor();
  await shot("downloads");
  if (process.env.BRIO_DOWNLOAD_TEST) {
    const pending = await p.evaluate(() => window.brio.resourceStatus());
    for (const item of pending.items.filter((i) => !i.ready)) {
      await p
        .getByRole("button", { name: /Descargar ·/ })
        .first()
        .click();
      await p
        .locator(".resourceProgress")
        .waitFor({ state: "hidden", timeout: 180000 });
      await p.waitForFunction(
        async (id) =>
          (await window.brio.resourceStatus()).items.find((i) => i.id === id)
            .ready,
        item.id,
        { timeout: 180000 },
      );
    }
    await shot("download-complete");
    console.log("PASS · descarga y verificación en perfil limpio");
  }
  await size(390, 844);
  await shot("downloads-mobile");
  await click("Cerrar");
  await size(1340, 890);
  assert.equal(await p.locator("aside .sideitem svg.mark").count(), 5);
  const sources = await p
    .locator("aside .mini .art")
    .evaluateAll((images) =>
      images.map((img) => img.naturalWidth > 0 && img.getAttribute("src")),
    );
  assert.equal(new Set(sources).size, 5);
  assert(sources.every((src) => src && src.startsWith("./relieves/")));
  await click("Mis mazos");
  await p.locator(".tile").last().waitFor();
  await p.evaluate(() =>
    Promise.all([...document.images].map((img) => img.decode())),
  );
  await shot("decks");
  await click("Desafío");
  assert(await p.getByRole("button", { name: "Iniciar desafío" }).isDisabled());
  await p.locator(".contender").first().click();
  await p.locator(".contender").nth(1).click();
  await p.mouse.move(1, 1);
  await shot("challenge");
  await size(390, 844);
  await shot("challenge-mobile");
  await click("Iniciar desafío");
  const lang = p.getByLabel("Idioma de las indicaciones");
  const question = p.locator("main h2").last();
  const first = await question.innerText();
  await lang.selectOption("en");
  await p
    .locator("main h2")
    .filter({ hasText: /Fill in/ })
    .waitFor();
  assert.match(await question.innerText(), /Fill in/);
  await click("Pista");
  await shot("challenge-quiz-mobile");
  await lang.selectOption("es");
  await p
    .locator("main h2")
    .filter({ hasText: /Completa/ })
    .waitFor();
  assert.equal(await question.innerText(), first);
  await size(1340, 890);
  await shot("challenge-quiz");
  for (let n = 4; n >= 0; n--) {
    await click("Revelar (−1 vida)");
    assert.equal(await p.locator("main .lives .full").count(), n);
    if (n) await click("Siguiente");
  }
  await p.getByText("Te quedaste sin vidas").waitFor();
  await shot("lost");
  await click("Volver a empezar");
  assert.equal(await question.innerText(), first);
  assert.equal(await p.locator("main .lives .full").count(), 5);
  await click("Inicio");
  await click("Seguir jugando");
  assert.equal(await question.innerText(), first);
  await click("Salir del desafío");
  await click("Salir");
  assert.equal(await p.locator(".contender[aria-pressed=true]").count(), 2);
  console.log(
    "PASS · cinco vidas compartidas, derrota, reinicio e idioma local",
  );
  await click("Inicio");
  await p.locator("aside h2").filter({ hasText: "Mazos recientes" }).waitFor();
  for (const [w, h] of [
    [1340, 890],
    [1280, 830],
    [390, 844],
  ]) {
    await size(w, h);
    await p.waitForFunction(
      () =>
        document.scrollingElement.scrollHeight <= innerHeight &&
        document.querySelector("main.home .callout")?.getBoundingClientRect()
          .bottom <= innerHeight,
    );
    if (w < 940) await click("Menú");
    const studyButton = p.getByRole("button", {
      name: "Estudiar",
      exact: true,
    });
    assert(await studyButton.isVisible());
    assert.equal(await studyButton.locator("*").count(), 0);
    assert.equal(
      await studyButton.evaluate((btn) => getComputedStyle(btn).justifyContent),
      "center",
    );
    assert.equal(
      await p
        .locator(
          'aside [aria-label="Buscar mazo"], aside [aria-label="Nuevo mazo"], .sidetitle button',
        )
        .count(),
      0,
    );
    const rows = await p
      .locator(".scroll")
      .evaluate((el) => [
        el.scrollHeight,
        el.clientHeight,
        ...Array.from(el.children, (btn) => btn.scrollWidth <= btn.clientWidth),
      ]);
    console.log("recent", w, h, rows);
    assert(rows.slice(2).every(Boolean));
    if (w < 940)
      await p.locator(".scrim").click({ position: { x: 365, y: 320 } });
  }
  await size(1340, 890);

  await p
    .locator("aside h2")
    .getByText("Mazos recientes")
    .or(p.locator("aside h2").filter({ hasText: "Mazos recientes" }))
    .first()
    .waitFor();
  const waitCards = () =>
    p.waitForFunction(
      () => !document.getAnimations().some((m) => m.id.startsWith("recent-")),
    );
  await p.emulateMedia({ reducedMotion: "no-preference" });
  const travel = await p.locator(".scroll").evaluate(async (el) => {
    const card = el.lastElementChild;
    const old = card.getBoundingClientRect().top;
    card.click();
    await new Promise(requestAnimationFrame);
    const animations = el
      .getAnimations({ subtree: true })
      .filter((m) => m.id.startsWith("recent-"));
    for (const a of animations) {
      a.pause();
      a.currentTime = a.effect.getTiming().duration * 0.5;
    }
    const top = card.getBoundingClientRect().top;
    return [
      animations.length,
      card === el.firstElementChild,
      card.matches(".active"),
      top < old && top > el.getBoundingClientRect().top + 20,
    ];
  });
  assert.deepEqual(travel, [6, true, true, true]);
  await shot("mid-reorder");
  await p.evaluate(() =>
    document
      .getAnimations()
      .filter((m) => m.id.startsWith("recent-"))
      .forEach((m) => m.play()),
  );
  await waitCards();
  await shot("end-reorder");
  await size(390, 680);
  await click("Menú");
  await p.locator(".mini").last().click();
  await p.locator("aside.shown").waitFor({ state: "hidden" });
  await click("Menú");
  assert.equal(await p.locator(".scroll").evaluate((el) => el.scrollTop), 0);
  await shot("reorder-mobile");
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.locator(".mini").nth(1).click();
  assert.equal(
    await p.evaluate(
      () =>
        document.getAnimations().filter((m) => m.id.startsWith("recent-"))
          .length,
    ),
    0,
  );
  await size(1340, 890);
  await p.emulateMedia({ reducedMotion: "no-preference" });
  console.log(
    "PASS · desplazamiento de tarjetas, menú compacto y movimiento reducido",
  );

  assert.match(await p.locator(".mini").first().innerText(), /Lo habitual/);
  await p.reload();
  await p.locator(".mini").first().waitFor();
  assert.match(await p.locator(".mini").first().innerText(), /Lo habitual/);
  assert.equal(
    await p.locator("aside").getByText("Añadir", { exact: true }).count(),
    0,
  );
  await click("Mis mazos");
  await click("Añadir mazo");
  await p.getByRole("heading", { name: "Nuevo mazo" }).waitFor();
  await click("Cerrar");
  await click("Mis mazos");
  await p.locator('input[type="search"]').fill("Presentarte");
  assert.equal(await p.locator(".tile").count(), 1);
  await p.locator(".tile").first().click();
  await click("Inicio");
  await size(960, 660);
  await shot("compact");
  await size(1340, 890);
  if (process.env.BRIO_FIXTURES) {
    const fixture = async (...names) => {
      await p
        .locator("input[type=file]")
        .setInputFiles(
          names.map((n) => path.join(process.env.BRIO_FIXTURES, n)),
        );
      await p
        .locator("dialog textarea,[role=alert]")
        .first()
        .waitFor({ timeout: 90000 });
      if (await p.locator("[role=alert]").count())
        throw Error(await p.locator("[role=alert]").first().innerText());
      const v = await p.locator("dialog textarea").inputValue();
      console.log(names.join(" "), v.length, v.slice(0, 110));
      return v;
    };
    await app.evaluate(({ session, app }) =>
      session.defaultSession.on("will-download", (_, item) =>
        item.setSavePath(app.getPath("userData") + "/" + item.getFilename()),
      ),
    );
    if (fs.existsSync(path.join(process.env.BRIO_FIXTURES, "scan.pdf"))) {
      assert.match(await fixture("scan.pdf"), /Aprender/i);
      await click("Cerrar");
    }
    const voice = await fixture("voz.wav");
    assert.match(voice, /country/i);
    assert(!voice.includes("00:00"));
    assert.equal(await p.locator(".film img").count(), 0);
    await shot("audio");
    await click("Guardar texto");
    await p.waitForTimeout(350);
    assert.match(
      fs.readFileSync(path.join(dir, "voz.txt"), "utf8"),
      /country/i,
    );
    await click("Cerrar");
    const docs = await fixture(
      "tema.docx",
      "ideas.pptx",
      "datos.xlsx",
      "tema.txt",
    );
    assert.match(docs, /estudiantes/);
    assert.match(docs, /diapositiva de ejemplo/i);
    assert.match(docs, /celda de ejemplo/i);
    await click("Cerrar");
    const video = await fixture("leccion.mp4");
    assert.match(video, /country/i);
    assert.match(video, /Texto en pantalla/);
    assert.equal(await p.locator(".film img").count(), 3);
    await shot("multimedia");
    await click("3 capturas en ZIP");
    await p.waitForTimeout(350);
    assert.equal(
      Object.keys(
        require("fflate").unzipSync(
          fs.readFileSync(path.join(dir, "leccion.zip")),
        ),
      ).length,
      3,
    );
    await size(390, 844);
    await shot("multimedia-mobile");
    await p.locator(".film button").first().click();
    await click("Captura siguiente");
    await shot("capture-mobile");
    await size(1340, 890);
    await shot("capture");
    await p.getByText("Guardar imagen").click();
    await p.waitForTimeout(350);
    assert(fs.readdirSync(dir).some((n) => n.endsWith(".jpg")));
    await p.keyboard.press("Escape");
    await p.locator(".preview").waitFor({ state: "detached" });
    await click("Cerrar");
    assert.equal(requests.length, 0);
  }

  await size(390, 844);
  await shot("mobile");
  await click("Menú");
  await click("Métodos");
  await shot("methods");
  await size(1280, 830);
  await click("Inicio");
  await click("Cambiar tema");
  await p.waitForTimeout(350);
  await shot("night");
  await click("Cambiar tema");
  await p.locator(".tile").first().click();
  const focusDeck = async () => {
    const item = p.locator(".mini.active");
    await item.focus();
    await p.keyboard.press("Tab");
    await p.keyboard.press("Shift+Tab");
    assert(
      await item.evaluate((btn) => {
        const title = btn.querySelector("span");
        const row = btn.getBoundingClientRect();
        const list = btn.parentElement.getBoundingClientRect();
        return (
          btn.matches(":focus-visible") &&
          title.scrollWidth <= title.clientWidth &&
          row.left >= list.left &&
          row.right <= list.right &&
          row.top >= list.top &&
          row.bottom <= list.bottom &&
          btn.nextElementSibling.getBoundingClientRect().top > row.bottom
        );
      }),
    );
  };
  await waitCards();
  await focusDeck();
  await p.locator(".orb").nth(1).hover();
  await p
    .locator(".orb")
    .nth(1)
    .evaluate((el) =>
      Promise.allSettled(el.getAnimations().map((a) => a.finished)),
    );
  await shot("path");
  await size(390, 844);
  await shot("path-mobile");
  await click("Menú");
  await focusDeck();
  await shot("sidebar-mobile");
  await p.locator(".scrim").click({ position: { x: 360, y: 400 } });
  await size(1280, 830);
  assert.equal(
    await p
      .getByRole("button", { name: "Estudiar mazo", exact: true })
      .locator("*")
      .count(),
    0,
  );
  await click("Estudiar mazo");
  await shot("quiz");
  await click("Pista");
  await click("Revelar");
  await click("Siguiente");
  await click("Modo ficha");
  await click("Voltear ficha");
  await click("Lo acerté");
  await click("Siguiente");
  await click("Pausar");
  await shot("path-results");
  await click("Ajustes de IA");
  await p
    .locator("dialog select")
    .first()
    .selectOption({ label: "Compatible con OpenAI" });
  await p
    .locator("input[type=url]")
    .fill("http://127.0.0.1:" + server.address().port + "/v1");
  await p.locator("input[type=password]").fill("simulated");
  await p.getByPlaceholder("Identificador del modelo").fill("test");
  await p.locator("input[type=checkbox]").uncheck();
  await click("Guardar conexión");
  await click("Inicio");
  await p
    .locator("input[type=file]")
    .setInputFiles([
      process.env.BRIO_PDF || path.resolve("tests/ejemplo.txt"),
      ...(process.env.BRIO_FIXTURES
        ? [path.join(process.env.BRIO_FIXTURES, "leccion.mp4")]
        : []),
    ]);
  await p
    .getByText("Nuevo mazo", { exact: true })
    .last()
    .waitFor({ timeout: 90000 });
  await p.locator("dialog select").nth(2).selectOption("choice");
  await p.locator("dialog select").nth(3).selectOption("3");
  await shot("draft");
  await click("Ampliar material de estudio");
  await shot("editor");
  await click("Listo");
  await click("Generar ejercicios");
  await click("Estudiar mazo");
  assert(requests[0].material.includes("Presentarte"));
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 3; i++) {
      if (!i) await click("Revelar");
      else {
        await p.locator(".choices button").filter({ hasText: "Hello" }).click();
        await click("Comprobar");
      }
      await click(i === 2 ? "Ver resultados" : "Siguiente");
    }
    if (j < 2) await click("Repetir con fallos primero");
  }
  await p.getByText(/Versión 2 lista/).waitFor();
  await shot("result");
  assert.equal(requests.length, 2);
  assert(requests[1].reforzar.length > 0);
  await click("Volver al mazo");
  await click("Regenerar");
  fail = true;
  await click("Regenerar ahora");
  await p.getByText(/Límite de uso/).waitFor();
  fail = false;
  await click("Regenerar");
  await click("Regenerar ahora");
  await p.getByText(/Versión 3 · 0/).waitFor();
  await click("Cambiar método");
  await p.locator("dialog select").nth(2).selectOption("blur");
  await click("Generar ejercicios");
  await click("Estudiar mazo");
  await p.locator("textarea").fill("Borrador");
  await lang.selectOption("en");
  await p.getByText(/Complete the greeting/).waitFor();
  assert.equal(await p.locator("textarea").inputValue(), "Borrador");
  const totalRequests = requests.length;
  await lang.selectOption("es");
  await lang.selectOption("en");
  assert.equal(requests.length, totalRequests);
  await shot("language");
  await click("Aclarar consigna · IA");
  await p.getByText("Explicación de prueba").waitFor();
  await p.locator("textarea").fill("Primero y segundo");
  fail = true;
  await click("Comprobar");
  await p.getByText(/Límite de uso/).waitFor();
  assert.equal(await p.locator(".feedback").count(), 0);
  assert.equal(await p.locator("textarea").inputValue(), "Primero y segundo");
  fail = false;
  await click("Comprobar");
  await p.getByText("Well done!").waitFor();
  await p.reload();
  await p.locator(".tile").first().click();
  await click("Continuar");
  await p.getByText("Well done!").waitFor();
  assert.equal(await p.locator("textarea").inputValue(), "Primero y segundo");
  await click("Pausar");
  if (process.env.BRIO_FIXTURES) {
    await click("Materiales");
    await p.locator(".film button").nth(2).waitFor();
    assert.match(requests[0].material, /country/i);
    assert(!JSON.stringify(requests).includes("data:image"));
    await shot("saved");
  }
  await click("Desafío");
  await p.locator(".contender").first().click();
  await click("Iniciar desafío");
  for (let n = 0; n < 3; n++) {
    await p.locator("textarea").fill("Hello");
    await click("Comprobar");
    await click(n === 2 ? "Ver resultados" : "Siguiente");
  }
  await p.getByText("¡Desafío superado!").waitFor();
  await shot("won");
  await click("Inicio");
  await p.locator(".tile").first().click();
  await click("Cambiar método");
  await p.locator("dialog select").nth(2).selectOption("lang");
  await p.getByLabel("Idioma de las indicaciones").selectOption("es");
  await click("Generar ejercicios");
  await click("Estudiar mazo");
  const spanish = await question.innerText();
  await p.locator("textarea").fill("My draft");
  await lang.selectOption("en");
  await p.getByText(/Write the sentence in English using/).waitFor();
  // Study shuffles the cards. Challenge starts at index zero.
  const match = spanish.match(/^Hablas de (Carlos|Ana|Juan)\. «(.+)»$/);
  assert(match);
  const quote = "“" + match[2] + "”";
  assert.equal(
    await question.innerText(),
    "You are talking about " + match[1] + ". " + quote,
  );
  assert.equal(await question.getAttribute("lang"), "en");
  assert.equal(await question.locator('[lang="es"]').innerText(), quote);
  assert.equal(await p.locator("textarea").inputValue(), "My draft");
  assert(!JSON.stringify(requests.at(-1).translate).includes("hermana"));
  await shot("context-en");
  await lang.selectOption("es");
  assert.equal(await question.innerText(), spanish);
  await click("Pausar");
  await click("Desafío");
  assert.equal(
    await p.locator(".contender").first().getAttribute("aria-pressed"),
    "true",
  );
  await click("Iniciar desafío");
  await lang.selectOption("en");
  await p.getByText(/Write the sentence in English using/).waitFor();
  assert.equal(
    await question.innerText(),
    "You are talking about Carlos. “La hermana de él está en clase.”",
  );
  assert(!(await p.locator("main").innerText()).includes("sister"));
  await shot("spanish-context");
  await size(390, 844);
  await shot("spanish-context-mobile");
  await p.locator("textarea").fill("His sister is in class.");
  await click("Comprobar");
  await p.getByText("Well done!").waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS", requests.length, dir);
}
run()
  .catch(async (e) => {
    console.error(
      e.message,
      await p
        ?.locator("body")
        .innerText()
        .catch(() => ""),
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await app?.close();
    server.close();
  });
