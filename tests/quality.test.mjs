import test from "node:test";
import assert from "node:assert/strict";
import { initial, localRound, upgradeLibrary } from "../src/english.mjs";
import {
  start,
  grade,
  norm,
  validate,
  methods,
  suggest,
  goals,
  areas,
  empty,
} from "../src/engine.mjs";
import {
  changeLanguage,
  presented,
  spanishSource,
} from "../src/instructions.mjs";
import {
  beginChallenge,
  assessChallenge,
  nextExercise,
} from "../src/challenge.mjs";

const key = [
  ["are", "Is", "her", "It’s", "am not", "from"],
  ["an", "boxes", "blue cars", "am", "Don’t", "in"],
  ["cooks", "drink", "Do", "an", "because", "Where"],
  ["Mia’s", "at", "on", "is never", "go home", "niece"],
  ["sing", "Can", "is running", "rains", "are", "aren’t"],
];
const secondKey =
  "is Are his its isn’t Peruvian a watches red_bikes is close on watches play Does a Why When Leo’s in in always_plays to nephew dance use are_playing snows is isn’t"
    .split(" ")
    .map((s) => s.replace("_", " "));
for (let d of initial().decks) {
  const sentences = new Set();
  for (let version = 1; version <= 3; version++) {
    const deck = d;
    for (const lang of ["es", "en"]) {
      test(
        deck.title +
          " v" +
          version +
          " " +
          lang +
          " · 6 ejercicios y sus 24 respuestas",
        async () => {
          const view = await changeLanguage(deck, lang);
          for (const [i, card] of view.cards.entries()) {
            const c = presented(view, card, i);
            assert(c.q && c.hint && c.why);
            assert.equal(c.options.length, 4);
            assert.equal(new Set(c.options.map(norm)).size, 4);
            const expected =
              version === 2 ? secondKey[deck.seed * 6 + i] : key[deck.seed][i];
            if (version === 3)
              assert(
                (" " + norm(c.answer) + " ").includes(
                  " " + norm(expected) + " ",
                ),
              );
            else assert.equal(c.answer, expected);
            assert.equal(c.options.filter((x) => x === c.answer).length, 1);
            if (version === 1) assert.equal(c.q.match(/___/g)?.length, 1);
            if (version === 2) {
              assert(!c.options.includes(c.q.match(/\[(.+)\]/)[1]));
              assert.notEqual(expected, key[deck.seed][i]);
            }
            const sentence =
              version === 3
                ? c.answer
                : c.q
                    .split("\n")
                    .at(-1)
                    .replace(/___|\[.+\]/, c.answer);
            if (lang === "es") {
              assert(!sentences.has(sentence));
              sentences.add(sentence);
            } else assert(sentences.has(sentence));
            for (const option of c.options)
              assert.equal(
                (await grade(c, option, "choice")).ok,
                option === c.answer,
              );
          }
        },
      );
    }
    d = localRound(d);
  }
}
test("La actualización deja intactos los mazos de IA y las sesiones", () => {
  const d = { ...initial().decks[0], edition: undefined };
  const ai = { ...d, ai: true },
    playing = start(d);
  const updated = upgradeLibrary({ decks: [d, ai, playing] });
  assert.equal(updated.decks[0].edition, 2);
  assert.equal(updated.decks[1], ai);
  assert.equal(updated.decks[2], playing);
});
test("Cada objetivo en cada área apunta a un método disponible", () => {
  for (const area in areas)
    for (const goal in goals)
      assert(Object.hasOwn(methods, suggest(area, goal)));
});
test("Intercalado con prioridades, selección y reanudación", () => {
  for (const topics of ["ABABAB", "ABACAB", "AABBC", "ABACDA"]) {
    const d = {
      ...empty,
      weak: ["A"],
      method: "mix",
      cards: [...topics].map((topic) => ({ topic })),
    };
    for (let n = 0; n < 100; n++) {
      const first = n % 2 === 0 ? 0 : undefined;
      const run = start(d, first);
      const { order } = run.session;
      if (first === 0) assert.equal(order[0], 0);
      assert.equal(new Set(order).size, topics.length);
      for (let i = 1; i < order.length; i++)
        assert.notEqual(topics[order[i]], topics[order[i - 1]]);
      assert.equal(start(run), run);
    }
  }
});
test("Todas las rutas de 1 a 6 ejercicios hasta ganar o agotar 5 vidas", () => {
  let leaves = 0;
  function walk(game, solved = new Set(), losses = 0) {
    assert.equal(game.solved, solved.size);
    assert.equal(game.lives, 5 - losses);
    if (game.phase !== "playing") {
      assert.equal(game.phase, losses === 5 ? "lost" : "won");
      assert(losses === 5 || solved.size === game.total);
      leaves++;
      return;
    }
    const card = game.order[game.index];
    assert(!solved.has(card));
    for (const ok of [true, false]) {
      const graded = assessChallenge(game, ok);
      assert.equal(assessChallenge(graded, !ok), graded);
      if (!ok && graded.lives) assert.equal(graded.order.at(-1), card);
      walk(
        nextExercise(graded),
        ok ? new Set([...solved, card]) : solved,
        losses + Number(!ok),
      );
    }
  }
  for (let total = 1; total <= 6; total++)
    walk(beginChallenge([{ id: "test", cards: Array(total).fill({}) }]));
  assert.equal(leaves, 923);
});
const good = {
  topic: "Datos",
  q: "¿Qué estructura procesa primero el último elemento que se añade?",
  hint: "Piensa en el orden de salida.",
  why: "El último elemento queda arriba.",
  answer: "pila",
  options: [],
};
test("Nunca aceptar una solución literal, plantillas o cuatro opciones engañosas", () => {
  const run = (overrides, method = "recall") =>
    validate({ cards: [{ ...good, ...overrides }] }, { count: 1, method });
  for (const row of [
    { q: "¿Recuerdas qué es una pila?" },
    { hint: "La respuesta es PILA." },
    { hint: "..." },
    { q: "situación y pregunta inequívoca" },
    { why: " " },
    { answer: "a".repeat(101) },
  ])
    assert.throws(() => run(row));
  for (const options of [
    ["pila", "PILA!", "cola", "arreglo"],
    ["pila", "…", "lista", "cola"],
    ["pilas", "cola", "arreglo", "lista"],
  ])
    assert.throws(() => run({ options }, "choice"));
  assert.doesNotThrow(() =>
    run({ answer: "-2", options: ["2", "-2", "4", "-4"] }, "choice"),
  );
  assert.notEqual(norm("C++"), norm("C"));
});
test("Errores de corrección nunca se convierten en aciertos", async () => {
  for (const output of [
    null,
    {},
    { ok: "false", comment: "sí" },
    { ok: true, comment: "  " },
  ]) {
    await assert.rejects(
      grade(good, "otra", "recall", { ask: async () => output }),
    );
  }
  await assert.rejects(grade(good, " ", "recall"));
});
test("La traducción conserva ejemplos, huecos y datos aun con un proveedor defectuoso", async () => {
  const d = {
    method: "recall",
    area: "Inglés",
    ai: true,
    cards: [{ ...good, q: 'Traduce "one" en el ejemplo número 5 ___.' }],
  };
  for (const q of [
    'Translate "two" in example 5 ___.',
    'Translate "one" in example 4 ___.',
    'Translate "one" in example 5 pila.',
  ]) {
    await assert.rejects(
      changeLanguage(d, "en", {
        ask: async () => ({ cards: [{ id: 0, ...good, q }] }),
      }),
    );
  }
  assert.equal(
    spanishSource("María is in the classroom.", "She’s in class."),
    false,
  );
  assert.equal(
    spanishSource(
      "La hermana de Carlos está en clase.",
      "His sister is in class.",
    ),
    true,
  );
});
test("Campos obligatorios por tipo y tarjetas incompletas", () => {
  for (const [method, bad] of Object.entries({
    teach: { example: "" },
    code: { snippet: "" },
    case: { scenario: "  " },
    worked: { steps: "___ y ___" },
    blur: { points: ["uno", "dos", "UNO"] },
    lang: { situation: "You are in the park." },
  })) {
    assert.throws(() =>
      validate({ cards: [{ ...good, ...bad }] }, { count: 1, method }),
    );
  }
});
