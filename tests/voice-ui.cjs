// Provide a WAV fixture as argv[2]. Never request a real microphone in tests.
const { _electron } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path"),
  fs = require("node:fs");
async function run() {
  const wav = path.resolve(process.argv[2] || "test-results/speech.wav");
  assert.ok(fs.existsSync(wav), "Provide a prerecorded mono WAV fixture.");
  const dir = fs.mkdtempSync(path.resolve("test-results/voice-"));
  const deck = {
    id: "voice",
    area: "General",
    method: "teach",
    title: "Astrofísica · Leyes de Kepler",
    count: 1,
    ai: true,
    history: [],
    archive: [],
    weak: [],
    version: 1,
    round: 0,
    cards: [
      {
        topic: "Órbita",
        q: "¿Cómo relaciona la tercera ley de Kepler el período orbital con la distancia a la estrella?",
        answer:
          "El período al cuadrado es proporcional al semieje mayor al cubo.",
        why: "A igual masa estelar, el período crece con la distancia.",
        options: [],
        hint: "Piensa en el semieje.",
      },
    ],
  };
  fs.writeFileSync(
    path.join(dir, "library.json"),
    JSON.stringify({ entered: true, decks: [deck] }),
  );
  const app = await _electron.launch({
    executablePath: process.argv[3] || require("electron"),
    args: [
      ...(process.argv[3] ? [] : ["."]),
      "--user-data-dir=" + dir,
      "--use-fake-device-for-media-stream",
      "--use-file-for-fake-audio-capture=" + wav,
    ],
    env: { ...process.env, BRIO_QA_DIR: dir, HOME: dir, USERPROFILE: dir },
  });
  let p;
  try {
    console.log(dir);
    const errors = [];
    p = await app.firstWindow();
    p.setDefaultTimeout(4800);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    const shot = async (id) => {
      await p.waitForTimeout(220);
      await p.screenshot({ path: path.join(dir, id + ".png") });
      assert.equal(
        await p.evaluate(() =>
          [
            document.documentElement,
            ...document.querySelectorAll("dialog,.voiceBox,.downloads"),
          ].every((e) => e.scrollWidth <= e.clientWidth + 1),
        ),
        true,
        id,
      );
    };
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler("ask");
      globalThis.testMessages = [];
      ipcMain.handle("ask", (_event, q) => {
        globalThis.testMessages.push(JSON.parse(q.input));
        return {
          ok: true,
          comment: "Contenido revisado.",
          delivery:
            "Aclara la relación entre la masa y el período con un ejemplo.",
        };
      });
    });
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
    await click("Estudiar mazo");
    await shot("study");
    const field = p.getByRole("textbox", { name: "Respuesta", exact: true });
    await p.evaluate(() => {
      const old = navigator.mediaDevices.getUserMedia.bind(
        navigator.mediaDevices,
      );
      navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(new DOMException("denied", "NotAllowedError"));
      window.restoreDevice = () => {
        navigator.mediaDevices.getUserMedia = old;
      };
    });
    await click("Responder con voz");
    await click("Empezar a grabar");
    await p.getByText(/Sin permiso de micrófono/).waitFor();
    await click("Seguir escribiendo");
    await p.evaluate(() => window.restoreDevice());
    await field.fill("Texto inicial.");
    await click("Responder con voz");
    await p.getByText("Empezar a grabar").waitFor();
    await shot("ready");
    await click("Empezar a grabar");
    await p.getByText("Detener y transcribir").waitFor();
    await shot("record");
    await click("Descartar grabación");
    assert.equal(await field.inputValue(), "Texto inicial.");
    // Drive the browser encoder with known speech, independent of OS capture devices.
    await p.evaluate(
      async (b64) => {
        const ctx = new AudioContext();
        const pcm = await ctx.decodeAudioData(
          Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer,
        );
        navigator.mediaDevices.getUserMedia = async () => {
          await ctx.resume();
          const mic = ctx.createMediaStreamDestination();
          const source = ctx.createBufferSource();
          source.buffer = pcm;
          source.connect(mic);
          source.start(ctx.currentTime + 0.1);
          window.fixtureStream = mic.stream;
          return mic.stream;
        };
      },
      fs.readFileSync(wav, "base64"),
    );
    await field.fill("");
    await click("Responder con voz");
    await click("Empezar a grabar");
    await p.getByText("Detener y transcribir").waitFor();
    await p.waitForTimeout(9400);
    await click("Detener y transcribir");
    await p
      .locator(".voiceBox textarea, .voiceBox [role=alert]")
      .first()
      .waitFor({ timeout: 45000 });
    assert.ok(
      await p.evaluate(() =>
        window.fixtureStream.getTracks().every((t) => t.readyState === "ended"),
      ),
    );
    assert.equal(await p.locator(".voiceBox [role=alert]").count(), 0);
    const transcription = p.locator(".voiceBox textarea");
    const result = await transcription.inputValue();
    console.log("Recognized:", result);
    assert.match(result, /Kepler|órbita|estrella|planeta/i);
    await shot("transcript");
    if (process.env.BRIO_PAUSE_TEST) {
      assert.ok(await p.locator(".voiceStats button").count());
      console.log(await p.locator(".voiceStats").innerText());
    }
    await transcription.fill("Eh, " + result);
    await click("Usar transcripción");
    assert.equal((await app.evaluate(() => globalThis.testMessages)).length, 0);
    await click("Comprobar");
    await p.getByText("Cómo lo explicaste").waitFor();
    assert.equal(
      await app.evaluate(
        () => globalThis.testMessages[0].oral.candidates[0].word,
      ),
      "eh",
    );
    await shot("feedback");
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler("resourceStatus");
      ipcMain.handle("resourceStatus", () => ({
        os: "Windows",
        arch: "x64",
        cores: 2,
        ramGiB: 4,
        items: [
          { id: "voice", bytes: 190085487, ready: false },
          { id: "turbo", bytes: 574041195, ready: false },
        ],
      }));
    });
    await p.evaluate(async () => {
      const db = await window.brio.load();
      db.dark = true;
      db.decks[0].session = null;
      await window.brio.save(db);
    });
    await p.reload();
    await p.locator(".tile").first().click();
    await click("Estudiar mazo");
    await p.setViewportSize({ width: 375, height: 760 });
    await field.fill("Borrador");
    await click("Responder con voz");
    await p.getByText("Te recomendamos escribir").waitFor();
    await shot("missing-mobile");
    await click("Seguir escribiendo");
    assert.equal(await field.inputValue(), "Borrador");
    await shot("mobile");
    assert.deepEqual(errors, []);
    console.log(
      "PASS microphone, local recognition, reviewed text, missing models, mobile",
    );
  } catch (e) {
    if (p) console.log((await p.locator("body").innerText()).slice(-700));
    throw e;
  } finally {
    await app.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
