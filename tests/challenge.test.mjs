import test from "node:test";
import assert from "node:assert/strict";
import {
  beginChallenge,
  assessChallenge,
  nextExercise,
} from "../src/challenge.mjs";
import { changeLanguage, presented } from "../src/instructions.mjs";

const decks = [
  {
    id: "one",
    cards: [{}],
    method: "flash",
    session: { entries: [{ ok: true }] },
  },
  { id: "two", cards: [{}], method: "code" },
];
test("Las vidas se comparten, los errores vuelven al final y cada respuesta cuenta una vez", () => {
  const previous = structuredClone(decks);
  const first = beginChallenge(decks);
  let game = assessChallenge(first, false);
  assert.equal(game.lives, 4);
  assert.equal(assessChallenge(game, false), game);
  game = nextExercise(game);
  assert.equal(game.order[game.index].id, "two");
  game = nextExercise(assessChallenge(game, true));
  assert.equal(game.order[game.index].id, "one");
  assert.equal(game.lives, 4);
  game = nextExercise(assessChallenge(game, true));
  assert.equal(game.phase, "won");
  assert.equal(game.solved, 2);
  assert.deepEqual(decks, previous);
});
test("Cinco fallos terminan el desafío incluso en mazos pequeños", () => {
  let game = beginChallenge(decks);
  for (let n = 4; n >= 0; n--) {
    game = nextExercise(assessChallenge(game, false));
    assert.equal(game.lives, n);
  }
  assert.equal(game.phase, "lost");
  assert.equal(assessChallenge(game, true), game);
  const retry = beginChallenge(decks);
  assert.equal(retry.lives, 5);
  assert.equal(retry.index, 0);
  assert.equal(retry.solved, 0);
  assert.equal(retry.order.length, 2);
  assert.throws(() => beginChallenge([]));
});
test("La traducción conserva el ejercicio, respeta huecos y usa caché", async () => {
  const card = {
    q: "Completa ___",
    hint: "Pista",
    why: "Motivo",
    answer: "Hi",
    options: ["Hi", "Bye"],
  };
  const d = { ai: true, area: "Inglés", cards: [card] };
  const text = {
    id: 0,
    q: "Complete ___",
    hint: "Hint",
    why: "Reason",
    answer: "never",
  };
  const translate = (cards) =>
    changeLanguage(d, "en", { ask: async () => ({ cards }) });
  await assert.rejects(translate([]));
  await assert.rejects(translate([{ ...text, q: "Complete Hi" }]));
  const en = await translate([text]);
  const shown = presented(en, en.cards[0], 0);
  assert.equal(shown.q, text.q);
  assert.equal(shown.answer, "Hi");
  assert.deepEqual(shown.options, card.options);
  const es = await changeLanguage(en, "es");
  assert.equal(presented(es, es.cards[0], 0).q, card.q);
  assert.deepEqual(await changeLanguage(es, "en"), en);
});
