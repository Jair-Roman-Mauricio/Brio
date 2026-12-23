import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze, transcribe } from "../desktop/voice.cjs";
import { speechEvidence } from "../src/speech.mjs";
import { grade } from "../src/engine.mjs";

test("El silencio y el audio fuera de límites se rechazan antes de cargar Whisper", async () => {
  for (const samples of [
    new Float32Array(16000),
    new Float32Array(16000).fill(NaN),
    new Float32Array(300),
    new Float32Array(302 * 16000),
    [],
  ])
    assert.throws(() => analyze(samples));
  await assert.rejects(transcribe({}, null, "ocr", "es"), /modelo/);
  await assert.rejects(transcribe({}, null, "voice", "ru"), /idioma/);
});
test("Mide pausas internas sin contar la espera al iniciar o detener", () => {
  const s = new Float32Array(16000 * 10);
  s.fill(0.15, 16000 * 2, 16000 * 4);
  s.fill(0.12, 16000 * 6, 16000 * 8);
  const stats = analyze(s);
  assert.equal(stats.pauses.length, 1);
  assert.ok(Math.abs(stats.pauses[0].seconds - 2) < 0.1);
  assert.equal(stats.seconds, 10);
});
test("Señala posibles muletillas sin contar coincidencias dentro de palabras", () => {
  assert.deepEqual(
    speechEvidence("La órbita de este exoplaneta. Vamos a ver un ejemplo.", {})
      .candidates,
    [],
  );
  assert.deepEqual(
    speechEvidence("Este… la velocidad cambia.", {}).candidates,
    [{ word: "este", count: 1 }],
  );
  const ev = speechEvidence(
    "Eh, o sea, EH... termómetro. Empezamos. You know.",
    { pauses: [{ start: 1, seconds: 2, before: "eliminado" }] },
  );
  assert.deepEqual(
    ev.candidates.map((x) => x.count),
    [2, 1, 1],
  );
  assert.equal(ev.pauses[0].before, undefined);
});
test("La voz pide orientación aparte, sin audio, incluso cuando coincide con la referencia", async () => {
  const example = {
    options: [],
    q: "¿Cómo funciona?",
    answer: "Eh, funciona.",
    why: "Prueba",
  };
  let sent;
  const api = {
    ask: async (msg) => {
      sent = msg;
      return {
        ok: true,
        comment: "Correcto",
        delivery: "Prueba enlazar las ideas.",
      };
    },
  };
  assert.deepEqual(await grade(example, example.answer, "teach", api), {
    ok: true,
  });
  assert.equal(sent, undefined);
  const response = await grade(example, example.answer, "teach", api, "es", {
    offset: 0,
    pauses: [],
    audio: "NO_COMPARTIR",
    seconds: 3,
  });
  assert.match(response.delivery, /enlazar/);
  assert.equal(response.ok, true);
  assert.doesNotMatch(sent.input, /NO_COMPARTIR/);
  assert.equal(JSON.parse(sent.input).oral.candidates[0].word, "eh");
  assert.match(sent.system, /no restan puntos/);
  await grade(example, "otra", "code", api, "es", { offset: 0 });
  assert.equal(JSON.parse(sent.input).oral, undefined);
});
