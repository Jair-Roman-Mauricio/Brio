const assert = require("node:assert/strict");
async function check() {
  const {
    generate,
    empty,
    finish,
    start,
    validate,
    grade,
    unique,
    methods,
    suggest,
  } = await import("../src/engine.mjs");
  const card = {
    q: "Traduce la oración del presente simple al español",
    topic: "Presente",
    hint: "Pronombre",
    answer: "Hola",
    why: "Saludo",
    options: ["Hola", "Adiós", "Sí", "No"],
  };
  assert(!unique(card.q + "!", [card.q]));
  assert(!unique(card.q + " ahora", [card.q]));
  assert.throws(() =>
    validate(
      { cards: [{ ...card, options: ["a", "a", "d", "f"] }] },
      { method: "choice", count: 1 },
      [],
    ),
  );
  assert.equal(suggest("Programación", "Recomendado por área"), "code");
  assert.equal(suggest("Inglés", "Recomendado por área"), "lang");
  assert.equal(suggest("Inglés", "Reconstruir un tema"), "blur");
  for (let method of Object.keys(methods)) {
    const sample = {
      ...card,
      options: method === "choice" ? card.options : [],
      ...{
        code: { snippet: "print(2+1)" },
        worked: { steps: "2+2 = ___" },
        teach: { example: "Un ejemplo sencillo" },
        case: { scenario: "El cliente saluda." },
        lang: {
          situation: "Es lunes por la mañana.",
          q: "Escribe la oración usando be.",
          answer: "It’s Monday morning.",
        },
        blur: { points: ["uno", "dos", "tres"] },
      }[method],
    };
    if (method !== "choice")
      assert.throws(() =>
        validate({ cards: [card] }, { method, count: 1 }, []),
      );
    const fake = { ask: async () => ({ cards: [sample] }) };
    let d = await generate(
      { ...empty, method, source: "Tema del documento", count: 1 },
      fake,
    );
    assert.equal(d.version, 1);
    for (let round = 1; round <= 3; round++) {
      d = start(d);
      assert.deepEqual(d.session.order, [0]);
      d.session.entries = [{ ...card, ok: false }];
      d = finish(d);
      assert.equal(d.round, round);
      assert.deepEqual(d.weak, [card.topic]);
    }
    assert.throws(() => start(d));
    await assert.rejects(generate(d, fake));
    d = await generate(d, {
      ask: async () => ({
        cards: [
          {
            ...sample,
            ...(method === "lang"
              ? { situation: "En la plaza hay dos perros." }
              : {}),
            q: "¿Qué regla aplica a la forma plural?",
          },
        ],
      }),
    });
    assert.equal(d.version, 2);
    assert.equal(d.round, 0);
    assert.equal(d.history.length, 3);
  }
  assert.equal((await grade(card, "Hola", "choice")).ok, true);
  assert.equal((await grade(card, "Adiós", "choice")).ok, false);
  console.log(
    "OK · 10 métodos, recomendaciones, límites, cambios de versión y respuestas",
  );
}
check();
