import test from "node:test";
import assert from "node:assert/strict";
import { grade } from "../src/engine.mjs";
import {
  translateFeedback,
  feedbackLanguage,
  explainMistake,
  readIssues,
  localWhy,
} from "../src/feedback.mjs";
import { initial } from "../src/english.mjs";

const card = {
  q: "Ask if the new student is from Peru. Use he.",
  topic: "Yes/no questions",
  options: [],
  answer: "Is he from Peru?",
  why: "Use is before he.",
};
const reply = "Where are you from?";
const deck = {
  area: "Inglés",
  method: "recall",
  instructionLang: "en",
  originalLang: "en",
  cards: [card],
};
const issues = [
  {
    title: "Tipo de pregunta",
    reason: "Con «Where» pides el lugar de origen.",
    fix: "Para confirmar el país, pregunta con «Is».",
  },
  {
    title: "Sujeto y verbo",
    reason: "«You» se refiere a tu interlocutor.",
    fix: "Usa «he» con «is» y coloca el verbo primero.",
  },
];
test("La evaluación recibe la consigna, el intento literal y el idioma de explicación elegido", async () => {
  assert.equal(feedbackLanguage(deck), "en");
  assert.equal(feedbackLanguage({ ...deck, feedbackLang: "es" }), "es");
  const review = await grade(
    card,
    reply,
    "recall",
    {
      ask: async ({ input, system }) => {
        assert.equal(JSON.parse(input).reply, reply);
        assert.equal(JSON.parse(input).feedbackLanguage, "Español");
        assert.match(system, /persona y concordancia/);
        return {
          ok: false,
          comment: "Tu pregunta es válida en otra situación.",
          issues,
        };
      },
    },
    "es",
  );
  assert.deepEqual(review.issues, issues);
  assert.equal(review.ok, false);
  assert.equal((await grade(card, card.answer, "recall")).ok, true);
});
test("El análisis opcional de una elección no puede modificar el veredicto", async () => {
  const why = await explainMistake(card, reply, "es", {
    ask: async () => ({ issues, ok: true }),
  });
  assert.deepEqual(why, issues);
  assert.deepEqual(readIssues([null, {}, issues[1], issues[1]]), [issues[1]]);
  assert.deepEqual(readIssues("xx"), []);
});
test("Al traducir solo se envía el desglose, se conserva la calificación y se reutiliza la traducción", async () => {
  const review = {
    lang: "en",
    ok: false,
    issues: issues.map((x) => ({ ...x, title: "Example " + x.title })),
    delivery: "Speak slowly.",
  };
  let calls = 0;
  const api = {
    ask: async ({ input, system }) => {
      calls++;
      assert.match(system, /Español/);
      assert.deepEqual(Object.keys(JSON.parse(input).feedback).sort(), [
        "delivery",
        "issues",
      ]);
      return {
        feedback: {
          ok: true,
          answer: "Wrong",
          issues,
          delivery: "Habla despacio.",
        },
      };
    },
  };
  const es = await translateFeedback(review, deck, 0, "es", api);
  assert.equal(es.ok, false);
  assert.deepEqual(es.issues, issues);
  assert.equal(es.delivery, "Habla despacio.");
  const en = await translateFeedback(es, deck, 0, "en", api);
  assert.equal(en.delivery, review.delivery);
  assert.equal((await translateFeedback(en, deck, 0, "es", api)).ok, false);
  assert.equal(calls, 1);
  await assert.rejects(
    translateFeedback(review, deck, 0, "es", {
      ask: async () => ({
        feedback: { issues: [issues[1]], delivery: "Algo" },
      }),
    }),
    /incompleta/,
  );
});
test("El modo local cambia los motivos guardados sin usar la API", async () => {
  const d = initial().decks[0];
  const review = await translateFeedback(
    { lang: "es", revealed: true, ok: false },
    d,
    0,
    "en",
  );
  assert.equal(review.why, localWhy(d, 0, "en"));
  assert.notEqual(review.why, d.cards[0].why);
});
