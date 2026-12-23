import test from "node:test";
import assert from "node:assert/strict";
import { upgradeLibrary } from "../src/english.mjs";
import { validate, empty, generate, grade } from "../src/engine.mjs";
import { changeLanguage, presented } from "../src/instructions.mjs";
import { conflictingRoles } from "../src/perspective.mjs";

const card = {
  q: "A boy wants to ask whether his parents are from Canada. Write the complete yes/no question in English.",
  answer: "Are your parents from Canada?",
  topic: "yes/no questions with be",
  hint: "Use the form of be that matches 'your parents' and place it first.",
  why: "Use your parents.",
  options: [],
};
const deck = {
  ...empty,
  ai: true,
  area: "Inglés",
  method: "recall",
  instructionLang: "en",
  originalLang: "en",
  cards: [card],
  count: 1,
};
const upgrade = (d) => upgradeLibrary({ decks: [d] }).decks[0];

test("Se aclara el interlocutor sin revelar el posesivo y se permite reintentar solo el fallo pendiente", async () => {
  const session = {
    order: [1, 0],
    entries: [{ cardIndex: 1, ok: true }],
    pending: {
      review: { ok: false },
      reply: "They are from Canada?",
      hint: true,
    },
  };
  const old = {
    ...deck,
    cards: [card, { ...card, q: "Ask a friend about their family." }],
    count: 2,
    session,
  };
  const fresh = upgrade(old);
  const c = fresh.cards[0];
  assert.match(c.q, /Ask Ben directly/);
  assert.match(c.q, /noun “parents”/);
  assert.doesNotMatch(c.q + c.hint, /your parents/i);
  assert.equal(c.answer, card.answer);
  assert.equal(fresh.session.pending.reply, session.pending.reply);
  assert.equal(fresh.session.pending.review, null);
  assert.equal(fresh.session.entries, session.entries);
  assert.equal(fresh.history, old.history);
  assert.equal(fresh.cards[1], old.cards[1]);
  assert.equal(upgrade(fresh), fresh);
  const es = await changeLanguage(fresh, "es", {
    ask: async ({ input }) => {
      const { translate } = JSON.parse(input);
      assert.deepEqual(
        translate.map((t) => t.id),
        [1],
      );
      return {
        cards: [
          {
            id: 1,
            q: "Pregunta por su familia.",
            hint: "Piensa en el interlocutor.",
            why: "Es tu interlocutor.",
          },
        ],
      };
    },
  });
  assert.match(
    presented(es, c, 0).q,
    /Pregúntale directamente si sus padres son de Canadá/,
  );
  assert.equal(es.cards[0], c);
  for (const review of [
    { ok: true },
    { ok: false, revealed: true },
    { manual: true },
  ]) {
    const s = { ...session, pending: { review } };
    assert.equal(upgrade({ ...old, session: s }).session, s);
  }
});
test("La reparación conserva los datos comprobados de otras preguntas y evita alterar consignas diferentes", () => {
  const other = {
    ...card,
    q: "A girl wants to ask if her mother is from Japan.",
    answer: "Is your mother from Japan?",
  };
  const es = {
    ...card,
    q: "Un chico quiere preguntar si sus padres son de Canadá.",
  };
  assert.match(
    upgrade({ ...deck, cards: [other] }).cards[0].q,
    /his mother is from Japan/,
  );
  assert.match(
    upgrade({ ...deck, originalLang: "es", cards: [es] }).cards[0].q,
    /Hablas con Ben/,
  );
  for (const x of [
    { ...card, q: card.q + " Keep the third person." },
    { ...card, answer: "Are my parents from Canada?" },
    { ...card, answer: "Are your parents from Mexico?" },
  ]) {
    assert.equal(upgrade({ ...deck, cards: [x] }).cards[0], x);
  }
  const cached = { ...card, q: "Ask Ben about his parents.", alternate: es };
  const repaired = upgrade({ ...deck, cards: [cached] }).cards[0];
  assert.equal(repaired.q, cached.q);
  assert.match(repaired.alternate.q, /Pregúntale directamente/);
});
test("La generación descarta cambios de perspectiva y conserva casos con un interlocutor explícito", async () => {
  for (const q of [
    card.q,
    "A girl wants to ask whether her parents live nearby.",
    "Una niña quiere preguntar si sus padres son de Canadá.",
    "You want to ask whether your parents are from Canada.",
  ]) {
    assert.throws(() => validate({ cards: [{ ...card, q }] }, deck));
  }
  const valid = {
    ...card,
    q: "A boy wants to ask his friend whether her parents are from Canada. Write his question using the noun parents.",
    hint: "Think about the listener.",
  };
  assert.equal(conflictingRoles(valid.q, valid.answer), false);
  assert.equal(conflictingRoles(card.q, "Are my parents from Canada?"), false);
  const d = await generate(
    { ...deck, cards: [] },
    {
      ask: async ({ system }) => {
        assert.match(system, /quién habla/);
        return { cards: [card, valid] };
      },
    },
  );
  assert.equal(d.cards[0].q, valid.q);
});
test("La traducción no puede invertir al interlocutor y la evaluación distingue el orden de la perspectiva", async () => {
  const source = {
    ...card,
    q: "Ask a classmate directly whether their parents are from Canada.",
  };
  await assert.rejects(
    changeLanguage({ ...deck, cards: [source] }, "es", {
      ask: async () => ({
        cards: [
          {
            ...card,
            id: 0,
            q: "Un chico quiere preguntar si sus padres son de Canadá.",
          },
        ],
      }),
    }),
    /incompleta/,
  );
  const result = await grade(source, "Are they from Canada?", "recall", {
    ask: async ({ system }) => {
      assert.match(system, /Acepta pronombres con referente claro/);
      assert.match(system, /orden interrogativo por separado/);
      return { ok: true, comment: "El referente ya está claro." };
    },
  });
  assert.equal(result.ok, true);
});
