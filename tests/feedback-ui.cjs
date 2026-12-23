const { _electron } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
async function run() {
  fs.mkdirSync("test-results", { recursive: true });
  const dir = fs.mkdtempSync(path.resolve("test-results/feedback-"));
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
            ...document.querySelectorAll("dialog, .feedback, .analysis-list"),
          ].every((el) => el.scrollWidth <= el.clientWidth + 1),
        ),
        n,
      );
    };
    const load = () => p.evaluate(() => window.brio.load());
    p.setDefaultTimeout(6500);
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler("ask");
      globalThis.calls = [];
      ipcMain.handle("ask", (_e, q) => {
        const data = JSON.parse(q.input);
        globalThis.calls.push(data);
        const es = {
          comment: "La pregunta está bien formada, pero pide otra información.",
          issues: [
            {
              title: "Tipo de pregunta",
              reason:
                "«Where» pide un lugar de origen. Aquí ya conoces el país y quieres confirmarlo.",
              fix: "Empieza con «Is» para que puedan responder sí o no.",
            },
            {
              title: "Sujeto y verbo",
              reason:
                "«You» se dirige a la persona con quien hablas. La consigna se refiere a otro estudiante.",
              fix: "Usa «he» con «is». En la pregunta, coloca el verbo antes del sujeto.",
            },
          ],
        };
        const en = {
          comment:
            "Your question is grammatical, but it asks for different information.",
          issues: [
            {
              title: "Question type",
              reason:
                "“Where” asks for a place. The task gives you a country to confirm.",
              fix: "Start with “Is” to ask a yes/no question.",
            },
            {
              title: "Subject and verb",
              reason:
                "“You” addresses the listener. The question is about a third person.",
              fix: "Use “he” with “is” and put the verb first.",
            },
          ],
        };
        const target = q.system.includes("into English") ? en : es;
        if (data.feedback) return { feedback: target };
        return {
          ok: false,
          ...(data.feedbackLanguage === "English" ? en : es),
        };
      });
    });
    await click("Explorar sin clave");
    await p.evaluate(async () => {
      await window.brio.configure({
        provider: "DeepSeek",
        key: "demo",
        model: "demo",
        remember: false,
      });
      const db = await window.brio.load();
      const card = {
        q: "Ask a yes/no question to find out if the new student is from Peru. Use “he”.",
        topic: "Yes/no questions",
        answer: "Is he from Peru?",
        why: "Put is before he.",
        options: [],
        hint: "Check the subject.",
        alternate: {
          q: "Pregunta si el nuevo estudiante es de Perú. Usa «he».",
          hint: "Fíjate en el sujeto.",
          why: "Coloca is antes de he.",
        },
      };
      db.decks = [
        {
          ...db.decks[0],
          cards: [card],
          count: 1,
          ai: true,
          method: "recall",
          instructionLang: "en",
          originalLang: "en",
          session: null,
        },
      ];
      await window.brio.save(db);
    });
    await p.reload();
    await p.locator(".tile").first().click();
    await click("Estudiar mazo");
    const answer = "Where are you from?";
    const attempt = async () => {
      await p
        .getByRole("textbox", { name: "Respuesta", exact: true })
        .fill(answer);
      await click("Comprobar");
      await p.locator(".feedback li").first().waitFor();
    };
    const control = p.getByLabel("Idioma de la explicación");
    const instruction = p.getByLabel("Idioma de las indicaciones");
    const wait = async (lang) =>
      p.locator('.feedback[lang="' + lang + '"]').waitFor();
    await attempt();
    await wait("en");
    await control.selectOption("es");
    await wait("es");
    assert.equal(await instruction.inputValue(), "en");
    assert.equal(await p.locator(".feedback li").count(), 2);
    assert.equal(await p.locator(".feedback pre").first().innerText(), answer);
    assert.equal(
      await p.locator(".feedback pre").last().innerText(),
      "Is he from Peru?",
    );
    await p
      .locator(".feedback")
      .evaluate((e) => e.scrollIntoView({ block: "center" }));
    await shot("analysis");
    await control.selectOption("en");
    await wait("en");
    await size(390, 844);
    await p
      .locator(".feedback")
      .evaluate((e) => e.scrollIntoView({ block: "start" }));
    await shot("analysis-mobile");
    await instruction.selectOption("es");
    await wait("es");
    assert.equal(await app.evaluate(() => globalThis.calls.length), 2);
    await p.reload();
    await p.locator(".tile").first().click();
    await click("Continuar");
    await wait("es");
    await click("Ver resultados");
    await p.locator(".report .analysis-list").waitFor();
    const row = (await load()).decks[0].history[0];
    assert.equal(row.score, 0);
    assert.equal(row.entries[0].feedbackLang, "es");
    assert.equal(row.entries[0].issues.length, 2);
    await size(1340, 890);
    await click("Desafío");
    await p.locator(".contender").first().click();
    await click("Iniciar desafío");
    for (let life = 4; life >= 0; life--) {
      await attempt();
      await wait("es");
      await control.selectOption("en");
      await wait("en");
      if (life) {
        assert.equal(await p.locator("main .lives .full").count(), life);
        await control.selectOption("es");
        await wait("es");
        await click("Siguiente");
      }
    }
    await p.getByText("Te quedaste sin vidas").waitFor();
    assert.equal(
      await p.locator(".challenge-end .analysis-list li").count(),
      2,
    );
    assert.equal(
      await app.evaluate(() => globalThis.calls.filter((c) => c.reply).length),
      6,
    );
    const beforeRepair = await app.evaluate(() => globalThis.calls.length);
    // A legacy prompt incorrectly made the listener the speaker.
    await p.evaluate(async () => {
      const db = await window.brio.load();
      const deck = db.decks[0];
      deck.instructionLang = deck.originalLang = "en";
      deck.cards = [
        {
          q: "A boy wants to ask whether his parents are from Canada. Write the complete yes/no question in English.",
          topic: "yes/no questions with be",
          answer: "Are your parents from Canada?",
          hint: "Use your parents.",
          why: "Put are before your parents.",
          options: [],
        },
      ];
      deck.session = {
        entries: [],
        order: [0],
        pending: {
          reply: "They are from Canada?",
          review: { ok: false, comment: "Previous correction" },
        },
      };
      await window.brio.save(db);
    });
    await p.reload();
    await p.locator(".tile").first().click();
    await click("Continuar");
    const attemptField = p.getByRole("textbox", {
      name: "Respuesta",
      exact: true,
    });
    assert.equal(await attemptField.inputValue(), "They are from Canada?");
    assert(await attemptField.isEditable());
    assert.equal(await p.locator(".feedback").count(), 0);
    await p.getByText(/Ask Ben directly/).waitFor();
    await click("Pista");
    assert.doesNotMatch(await p.locator("main").innerText(), /your parents/i);
    await shot("roles-en");
    await instruction.selectOption("es");
    await p.getByText(/Pregúntale directamente/).waitFor();
    await size(390, 844);
    await shot("roles-es");
    await attemptField.fill("Are your parents from Canada?");
    await click("Comprobar");
    await p.getByText("¡Bien hecho!").waitFor();
    assert.equal(
      await app.evaluate(() => globalThis.calls.length),
      beforeRepair,
    );
    assert.deepEqual(errors, []);
    console.log("PASS · corrección ES y EN, memoria, historial y cinco vidas");
  } finally {
    await app.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
