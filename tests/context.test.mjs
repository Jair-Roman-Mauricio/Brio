import test from "node:test";
import assert from "node:assert/strict";
import { generate, validate, empty } from "../src/engine.mjs";
import { presented, changeLanguage } from "../src/instructions.mjs";

const es =
  "Hablas de Carlos y quieres decir que la hermana de Carlos está en clase.";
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
    assert.equal(view.q, es);
    assert.equal(view.task, taskEn);
    assert.equal(view.hint, alt.hint);
    assert.equal(presented({ ...deck, instructionLang: "es" }, card, 0).q, es);
    assert.equal(
      presented(
        { ...deck, originalLang: "en" },
        { ...base, ...alt, alternate: card },
        0,
      ).q,
      es,
    );
  }
  assert.equal(presented(deck, { ...base, q: es, alternate: alt }, 0).q, es);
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
  assert.equal(view.q, es);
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
  assert.equal(presented(again, again.cards[0], 0).q, es);
  for (const bad of [
    { situation: en },
    { situation: base.answer },
    { q: taskEn + " " + base.answer },
    { hint: base.answer },
  ]) {
    assert.throws(() => validate({ cards: [{ ...row, ...bad }] }, deck, []));
  }
});
