import test from "node:test";
import assert from "node:assert/strict";
import { empty, generate, start, finish } from "../src/engine.mjs";
import {
  analyzeSource,
  batchCount,
  recommendCounts,
  sourceBlocks,
  prioritizeSection,
  batches,
  totalExercises,
} from "../src/route.mjs";
import { changeLanguage } from "../src/instructions.mjs";

const source = "A".repeat(700) + "B".repeat(700) + "Última regla";
const outline = [
  { title: "Afirmaciones", skills: ["Entender", "Usar"], blocks: [1, 3] },
  { title: "Negación", skills: ["Negar"], blocks: [2] },
];
const analyze = (sections) =>
  analyzeSource(
    { source },
    {
      ask: async ({ input }) => {
        assert.equal(
          JSON.parse(input)
            .blocks.map((x) => x.text)
            .join(""),
          source,
        );
        return { sections };
      },
    },
  );
const suggested = await analyze(outline);
// These deliberately larger manual selections exercise split batches.
const sections = suggested.map((s, i) => ({ ...s, count: [8, 6][i] }));
const deck = {
  ...empty,
  area: "Inglés",
  source,
  method: "recall",
  sections,
  count: "auto",
};
const card = (n, skill) => ({
  q: "Resuelve el caso " + n + " ahora.",
  answer: "Hello",
  hint: "Una pista",
  why: "Explicación",
  topic: "Concepto " + n,
  skill,
  options: [],
});
function mock() {
  let n = 0;
  return {
    ask: async ({ input }) => {
      const x = JSON.parse(input);
      return { cards: x.secuencia.map((skill) => card(++n, skill)) };
    },
  };
}

test("Cobertura íntegra, incluso con saltos, acentos, emoji y párrafos extensos", () => {
  const data = "a".repeat(699) + "🦫\nÁrbol. " + "nuevo párrafo\n".repeat(4000);
  const blocks = sourceBlocks(data);
  assert.equal(blocks.join(""), data);
  assert(blocks.every((s) => s.length <= 700 && !/[\uD800-\uDBFF]$/.test(s)));
  assert.equal(totalExercises(suggested), 7);
  assert.equal(totalExercises(sections), 14);
  const jobs = batches(deck);
  assert.equal(jobs.length, 3);
  assert.equal(jobs[0].material, "A".repeat(700) + "\n\nÚltima regla");
  assert.equal(jobs[2].material, "B".repeat(700));
});
test("Rechaza análisis incompletos, referencias inexistentes o temas duplicados", async () => {
  for (const patch of [
    { blocks: [1] },
    { blocks: [1, 3, 4] },
    { skills: [] },
    { skills: ["decir", "Decir"] },
    { title: "negación" },
  ]) {
    await assert.rejects(
      analyze([{ ...outline[0], ...patch }, outline[1]]),
      /análisis/,
    );
  }
});
test("Pide solo los objetivos faltantes y preserva respuestas válidas entre intentos", async () => {
  const cache = new Map(),
    calls = [];
  let n = 0;
  const api = {
    ask: async ({ input }) => {
      const q = JSON.parse(input);
      calls.push([...q.secuencia]);
      if (calls.length === 1)
        return { cards: [card(++n, 1), card(n, 2), card(++n, 9)] };
      if (calls.length === 2) return { cards: [] };
      return { cards: q.secuencia.map((skill) => card(++n, skill)) };
    },
  };
  await assert.rejects(generate(deck, api, undefined, cache), /Tramo 1/);
  assert.equal(deck.cards.length, 0);
  const d = await generate(deck, api, undefined, cache);
  assert.deepEqual(calls.slice(0, 3), [
    [1, 2, 1, 2, 1, 2],
    [2, 1, 2, 1, 2],
    [2, 1, 2, 1, 2],
  ]);
  assert.equal(d.cards[0].q, card(1, 1).q);
  assert.equal(d.count, 14);
  assert.equal(new Set(d.cards.map((c) => c.q)).size, 14);
  assert.equal(
    d.cards.filter((c) => c.section === 0 && c.skill === 2).length,
    4,
  );
});
test("Puede empezar por otro tema, reanudar y finalizar tres rondas sin perder la ruta", async () => {
  const api = mock();
  let d = await generate(deck, api);
  const indices = d.cards.map((_, i) => i);
  assert.deepEqual(start(d).session.order, indices);
  assert.deepEqual(
    start(d, 9).session.order.slice(0, 6),
    [9, 8, 10, 11, 12, 13],
  );
  const partial = start(d);
  partial.session.entries = [{ cardIndex: 0 }];
  assert.equal(prioritizeSection(partial, 8).session.order[1], 8);
  partial.session.pending = { reply: "un borrador" };
  assert.equal(prioritizeSection(partial, 9), partial);
  for (let i = 0; i < 3; i++) {
    d = start(d);
    const order = d.session.order;
    assert.deepEqual(
      [...order].sort((a, b) => a - b),
      indices,
    );
    assert(order.slice(0, 8).every((j) => d.cards[j].section === 0));
    d.session.entries = order.map((cardIndex) => ({
      ...d.cards[cardIndex],
      cardIndex,
      ok: cardIndex !== 1,
    }));
    d = finish(d);
  }
  const fresh = await generate(d, api);
  assert.equal(fresh.round, 0);
  assert.equal(fresh.history.length, 3);
  assert.deepEqual(fresh.sections, d.sections);
  assert(fresh.cards.every((c) => !d.cards.some((x) => x.q === c.q)));
});
test("144 ejercicios sin pérdidas y traducciones en grupos de seis", async () => {
  const sections = Array.from({ length: 12 }, (_, i) => ({
    ...outline[0],
    count: 12,
    title: "Unidad " + i,
  }));
  const d = await generate({ ...deck, sections }, mock());
  assert.equal(d.count, 144);
  let calls = 0;
  const result = await changeLanguage(d, "en", {
    ask: async ({ input }) => {
      calls++;
      const { translate } = JSON.parse(input);
      assert(translate.length <= 6);
      return {
        cards: translate.map((t) => ({
          ...t,
          q: "Study case " + (t.id + 1) + " now.",
        })),
      };
    },
  });
  assert.equal(calls, 24);
  assert.equal(result.cards[143].section, 11);
  assert.equal(result.cards[143].alternate.q, "Study case 144 now.");
});

test("La ficha introductoria con diez temas y 31 objetivos requiere diez tandas en lugar de veinte", async () => {
  const text = (await import("../src/lessons.json", { with: { type: "json" } }))
    .default[0];
  const counts = [4, 2, 4, 4, 3, 4, 2, 3, 3, 2];
  const rows = counts.map((n, i) => ({
    title: "Tema " + i,
    skills: Array.from({ length: n }, (_, j) => "Objetivo " + i + "." + j),
    blocks: sourceBlocks(text).map((_, k) => k + 1),
  }));
  const plan = await analyzeSource(
    { source: text },
    { ask: async () => ({ sections: rows }) },
  );
  assert(totalExercises(plan) >= 30 && totalExercises(plan) <= 40);
  assert.equal(batchCount(plan), 10);
  assert.equal(plan[1].count, 3);
  assert.deepEqual(recommendCounts(rows, text + "\n" + text), plan);
  assert(plan.every((s, i) => s.count >= counts[i] && s.count <= 6));
  const generated = await generate(
    { ...deck, source: text, sections: plan },
    mock(),
  );
  for (const [i, n] of counts.entries()) {
    const skills = generated.cards
      .filter((c) => c.section === i)
      .map((c) => c.skill);
    assert.equal(new Set(skills).size, n);
  }
});
test("Las recomendaciones se adaptan al material, respetan mínimos y dejan intacta la selección manual", () => {
  const rows = Array.from({ length: 8 }, () => ({
    ...outline[0],
    skills: ["Uno", "Dos", "Tres", "Cuatro"],
    count: 12,
  }));
  const lengths = [120, 2400, 12000].map((n) =>
    totalExercises(recommendCounts(rows, "x".repeat(n))),
  );
  assert.deepEqual(lengths, [32, 37, 48]);
  assert.equal(totalExercises(rows), 96);
  assert.equal(
    totalExercises(recommendCounts([outline[1]], "Una regla muy corta.")),
    3,
  );
});
test("Admite índices numéricos en texto y recupera índices omitidos solo para un objetivo único", async () => {
  const single = [{ ...outline[1], count: 3 }];
  const d = await generate(
    { ...deck, sections: single },
    { ask: async () => ({ cards: [card(1, "1"), card(2), card(3, 1)] }) },
  );
  assert.deepEqual(
    d.cards.map((c) => c.skill),
    [1, 1, 1],
  );
  let calls = 0;
  await assert.rejects(
    generate(
      { ...deck, sections: [{ ...outline[0], count: 3 }] },
      {
        ask: async ({ system }) => {
          if (calls++) assert.match(system, /secuencia pendiente/);
          return { cards: [card(1, "1"), card(2), card(3, 5)] };
        },
      },
    ),
    /completó 1 de 3/,
  );
  assert.equal(calls, 2);
});
