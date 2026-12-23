import test from "node:test";
import assert from "node:assert/strict";
import { generate, validate, empty } from "../src/engine.mjs";
import { presented, changeLanguage } from "../src/instructions.mjs";

const es =
  "Hablas de Carlos y quieres decir que la hermana de Carlos está en clase.";
const mixed =
  "You are talking about Carlos and want to say “La hermana de Carlos está en clase.”";
const en = "You want to say that Carlos’s sister is in class.";
const taskEs =
  "Escribe la oración en inglés con el posesivo adecuado y el verbo be.";
const taskEn =
  "Write the sentence in English using the correct possessive and the verb be.";
const base = {
  answer: "His sister is in class.",
  hint: "Piensa en el dueño.",
  why: "El posesivo concuerda con el dueño.",
  topic: "Posesivos",
  options: [],
};
const alt = {
  q: en + " " + taskEn,
  hint: "Think about the owner.",
  why: "Choose the possessive based on the owner.",
};
const deck = {
  ...empty,
  method: "lang",
  area: "Inglés",
  instructionLang: "en",
  count: 1,
};
test("Un mazo existente con traducción guardada recupera la situación original", () => {
  for (const sep of [" ", "\n\n"]) {
    const card = { ...base, q: es + sep + taskEs, alternate: alt };
    const view = presented(deck, card, 0);
    assert.equal(view.q, mixed);
    assert.equal(view.task, taskEn);
    assert.equal(view.hint, alt.hint);
    assert.equal(presented({ ...deck, instructionLang: "es" }, card, 0).q, es);
    assert.equal(
      presented(
        { ...deck, originalLang: "en" },
        { ...base, ...alt, alternate: card },
        0,
      ).q,
      mixed,
    );
  }
  assert.equal(presented(deck, { ...base, q: es, alternate: alt }, 0).q, mixed);
});
test("Una tarjeta antigua solo en inglés espera una fuente española sin exponer la traducción", async () => {
  const d = { ...deck, originalLang: "en", cards: [{ ...base, ...alt }] };
  const before = presented(d, d.cards[0], 0);
  assert.equal(before.missingSource, true);
  assert.equal(before.q, "");
  const fixed = await changeLanguage(d, "es", {
    ask: async () => ({ cards: [{ ...base, id: 0, q: es + " " + taskEs }] }),
  });
  assert.equal(presented(fixed, fixed.cards[0], 0).q, es);
});
test("La situación en español se conserva al generar, traducir y retomar", async () => {
  const row = { ...base, q: taskEn, situation: es };
  const generated = await generate(deck, {
    ask: async () => ({ cards: [row] }),
  });
  const view = presented(generated, generated.cards[0], 0);
  assert.equal(view.q, mixed);
  assert.equal(view.task, taskEn);
  const spanish = await changeLanguage(generated, "es", {
    ask: async ({ input }) => {
      assert.equal(JSON.parse(input).translate[0].q, taskEn);
      assert(!input.includes(es));
      return { cards: [{ id: 0, ...base, q: taskEs }] };
    },
  });
  assert.equal(presented(spanish, spanish.cards[0], 0).q, es);
  assert.equal(presented(spanish, spanish.cards[0], 0).task, taskEs);
  const again = await changeLanguage(spanish, "en");
  assert.equal(presented(again, again.cards[0], 0).q, mixed);
  for (const bad of [
    { situation: en },
    { situation: base.answer },
    { q: taskEn + " " + base.answer },
    { hint: base.answer },
  ]) {
    assert.throws(() => validate({ cards: [{ ...row, ...bad }] }, deck, []));
  }
});

test("El contexto se traduce por separado sin enviar la frase ni alterar el borrador", async () => {
  const source = "La hermana de él está en clase.";
  const context = "You are talking about Carlos.";
  const row = { ...base, context, q: taskEn, situation: source };
  const generated = await generate(deck, {
    ask: async ({ system }) => {
      assert.match(system, /"context"/);
      return { cards: [row] };
    },
  });
  generated.session = { pending: { reply: "His sister" } };
  const api = (ctx) => ({
    ask: async ({ input }) => {
      const { translate } = JSON.parse(input);
      assert.equal(translate[0].context, context);
      assert(!input.includes(source));
      return {
        cards: [
          { id: 0, ...base, q: taskEs, context: ctx, situation: base.answer },
        ],
      };
    },
  });
  for (const invalid of [undefined, " ", context, base.answer])
    await assert.rejects(changeLanguage(generated, "es", api(invalid)));
  const esDeck = await changeLanguage(
    generated,
    "es",
    api("Hablas de Carlos."),
  );
  assert.equal(
    presented(esDeck, esDeck.cards[0], 0).q,
    "Hablas de Carlos. «La hermana de él está en clase.»",
  );
  const cached = await changeLanguage(JSON.parse(JSON.stringify(esDeck)), "en");
  assert.equal(
    presented(cached, cached.cards[0], 0).q,
    context + " “" + source + "”",
  );
  assert.equal(cached.session.pending.reply, "His sister");
  assert.equal(cached.cards[0].answer, base.answer);
  for (const bad of [
    { context: base.answer },
    { context: "Hablas de Carlos." },
    { q: taskEs },
    { situation: en },
  ])
    assert.throws(() => validate({ cards: [{ ...row, ...bad }] }, deck));
});
test("Las tarjetas antiguas separan el discurso indirecto, las citas y las pautas", () => {
  for (const [spanish, english, expected] of [
    [
      "Hablas de Carlos y quieres decir que la hermana de él está en clase.",
      "You are talking about Carlos and want to say that Carlos's sister is in class.",
      "You are talking about Carlos and want to say “La hermana de él está en clase.”",
    ],
    [
      "Tienes una foto de un perro y quieres decir: Su cama está en la cocina. Es cómoda.",
      "You have a photo of a dog and want to express: 'Its bed is in the kitchen. It is comfortable.'",
      "You have a photo of a dog and want to say “Su cama está en la cocina. Es cómoda.”",
    ],
    [
      "Quieres decir que tu clase es el lunes.",
      "You want to say that your class is on Monday.",
      "You want to say “Tu clase es el lunes.”",
    ],
    [
      "La hermana de él está en clase.",
      "His sister is in class.",
      "La hermana de él está en clase.",
    ],
  ]) {
    const c = {
      ...base,
      q: spanish + " " + taskEs,
      alternate: { ...alt, q: english + " " + taskEn },
    };
    const v = presented(deck, c, 0);
    assert.equal(v.q, expected);
    assert.equal(v.task, taskEn);
    assert.equal(
      presented({ ...deck, instructionLang: "es" }, c, 0).q,
      spanish,
    );
  }
});
test("Separa la frase al traducir una tarjeta anterior sin traducción en caché", async () => {
  const d = {
    ...deck,
    originalLang: "es",
    instructionLang: "es",
    cards: [{ ...base, q: taskEs, situation: es }],
  };
  const translated = await changeLanguage(d, "en", {
    ask: async ({ input }) => {
      assert(!input.includes("hermana"));
      assert.equal(JSON.parse(input).translate[0].context, "Hablas de Carlos");
      return {
        cards: [
          {
            id: 0,
            ...alt,
            q: taskEn,
            context: "You are talking about Carlos.",
          },
        ],
      };
    },
  });
  assert.equal(
    presented(translated, translated.cards[0], 0).q,
    "You are talking about Carlos. “La hermana de Carlos está en clase.”",
  );
});
